"use server";

/**
 * Paso 8: facturas a aseguradoras (emitir → radicar → pagar / glosar) y honorarios.
 * Neon por HTTP no tiene transacciones interactivas: cada operación de varias tablas
 * es UNA sentencia SQL con CTEs, que Postgres ejecuta de forma atómica.
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { requerirSede } from "./sede";
import { hoyISO, rangoDia, sumarDias } from "./fechas";
import { filas, getHonorariosMes, rangoMes } from "./facturacion";

const { facturas, honorarios, profesionales } = schema;

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "fecha inválida");

const EmitirSchema = z
  .object({ aseguradoraId: z.coerce.number().int().positive("elige la aseguradora"), desde: fecha, hasta: fecha })
  .refine((d) => d.desde <= d.hasta, "el periodo termina antes de empezar")
  .refine((d) => d.hasta <= hoyISO(), "el periodo no puede terminar en el futuro");

export async function emitirFactura(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("facturacion");
  const parsed = EmitirSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { aseguradoraId, desde, hasta } = parsed.data;
  const ini = rangoDia(desde).inicio;
  const fin = rangoDia(sumarDias(hasta, 1)).inicio;

  // Selecciona lo pendiente (bloqueándolo), crea la factura y la asigna: todo en una sentencia.
  const r = filas<{ id: number }>(
    await db.execute(sql`
      with sel as (
        select id, monto from pagos
        where metodo = 'seguro' and estado = 'pendiente' and factura_id is null
          and aseguradora_id = ${aseguradoraId} and fecha >= ${ini.toISOString()} and fecha < ${fin.toISOString()}
        for update
      ), f as (
        insert into facturas (consecutivo, aseguradora_id, periodo_desde, periodo_hasta, emitida_por, total)
        select coalesce((select max(consecutivo) from facturas), 0) + 1, ${aseguradoraId}, ${desde}, ${hasta}, ${u.id}, sum(monto)
        from sel having count(*) > 0
        returning id
      ), asignar as (
        update pagos set factura_id = (select id from f) where id in (select id from sel) and exists (select 1 from f)
      )
      select id from f`),
  );
  if (!r[0]) return { error: "No hay atenciones pendientes de facturar a esa aseguradora en ese periodo." };
  revalidatePath("/facturacion");
  redirect(`/facturacion/${r[0].id}`);
}

const RadicarSchema = z.object({
  id: z.coerce.number().int().positive(),
  radicadaEn: fecha.refine((f) => f <= hoyISO(), "la fecha de radicación no puede ser futura"),
  numeroRadicado: z.string().trim().min(3, "escribe el número de radicado que te dio la EPS").max(40),
});

export async function radicarFactura(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("facturacion");
  const parsed = RadicarSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, ...d } = parsed.data;
  const [f] = await db.update(facturas).set({ ...d, estado: "radicada" }).where(and(eq(facturas.id, id), eq(facturas.estado, "emitida"))).returning({ id: facturas.id });
  if (!f) return { error: "Sólo se radica una factura emitida." };
  revalidatePath(`/facturacion/${id}`);
  return { error: null };
}

const PagoSchema = z.object({
  id: z.coerce.number().int().positive(),
  pagadaEn: fecha.refine((f) => f <= hoyISO(), "la fecha de pago no puede ser futura"),
  valorPagado: z.coerce.number().min(0, "valor inválido"),
  observaciones: z.string().trim().max(1000).optional(),
});

/** Registra el pago de la EPS. Si paga menos, la diferencia es glosa y hay que explicarla. */
export async function pagarFactura(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("facturacion");
  const parsed = PagoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [f] = await db.select().from(facturas).where(eq(facturas.id, d.id));
  if (!f || f.estado !== "radicada") return { error: "Sólo se registra el pago de una factura radicada." };
  const total = Number(f.total);
  if (d.valorPagado > total) return { error: "La EPS no puede pagar más que el total de la factura." };
  if (d.pagadaEn < (f.radicadaEn ?? "")) return { error: "El pago no puede ser anterior a la radicación." };
  const glosa = Math.round((total - d.valorPagado) * 100) / 100;
  if (glosa > 0 && (d.observaciones?.length ?? 0) < 5) return { error: "La EPS pagó menos: escribe el motivo de la glosa en observaciones." };

  await db.execute(sql`
    with f as (
      update facturas set estado = 'pagada', pagada_en = ${d.pagadaEn}, valor_pagado = ${d.valorPagado.toFixed(2)},
        glosa = ${glosa.toFixed(2)}, observaciones = ${d.observaciones || null}
      where id = ${d.id} and estado = 'radicada' returning id
    )
    update pagos set estado = 'pagado' where factura_id in (select id from f)`);
  revalidatePath(`/facturacion/${d.id}`);
  revalidatePath("/caja");
  return { error: null };
}

/** Anula una factura no pagada y libera sus atenciones para volver a facturarlas. */
export async function anularFactura(fd: FormData) {
  await requerir("facturacion");
  const id = Number(fd.get("id"));
  await db.execute(sql`
    with f as (update facturas set estado = 'anulada' where id = ${id} and estado in ('emitida', 'radicada') returning id)
    update pagos set factura_id = null where factura_id in (select id from f)`);
  revalidatePath("/facturacion");
  revalidatePath(`/facturacion/${id}`);
}

/* ───────────── Honorarios ───────────── */

const mesSchema = z.string().regex(/^\d{4}-\d{2}$/);

export async function actualizarPorcentaje(fd: FormData) {
  await requerir("honorarios");
  const id = Number(fd.get("profesionalId"));
  const pct = Number(fd.get("porcentaje"));
  if (!Number.isInteger(pct) || pct < 0 || pct > 100) return;
  await db.update(profesionales).set({ porcentajeHonorario: pct }).where(eq(profesionales.id, id));
  revalidatePath("/honorarios");
}

/** Congela la liquidación de un mes ya terminado. */
export async function liquidarHonorario(fd: FormData) {
  const u = await requerir("honorarios");
  const mes = mesSchema.parse(fd.get("mes"));
  const profesionalId = Number(fd.get("profesionalId"));
  if (rangoMes(mes).fin > new Date()) return; // el mes aún no termina
  const fila = (await getHonorariosMes(mes)).find((x) => x.pro.id === profesionalId);
  if (!fila || fila.liquidacion || fila.atenciones === 0) return;
  const monto = Math.round((fila.base * fila.pro.porcentajeHonorario) / 100);
  await db
    .insert(honorarios)
    .values({
      profesionalId,
      mes,
      atenciones: fila.atenciones,
      base: fila.base.toFixed(2),
      porcentaje: fila.pro.porcentajeHonorario,
      monto: monto.toFixed(2),
      liquidadoPor: u.id,
    })
    .onConflictDoNothing();
  revalidatePath("/honorarios");
}

/** Deshace una liquidación aún no pagada (para corregir el porcentaje y volver a liquidar). */
export async function reabrirHonorario(fd: FormData) {
  await requerir("honorarios");
  await db.delete(honorarios).where(and(eq(honorarios.id, Number(fd.get("id"))), isNull(honorarios.egresoId)));
  revalidatePath("/honorarios");
}

/** Paga la liquidación: registra el egreso de honorarios (por transferencia, no sale de la caja). */
export async function pagarHonorario(fd: FormData) {
  const u = await requerir("honorarios");
  const sede = await requerirSede();
  const id = Number(fd.get("id"));
  await db.execute(sql`
    with h as (
      select h.id, h.mes, h.monto, p.nombre from honorarios h join profesionales p on p.id = h.profesional_id
      where h.id = ${id} and h.egreso_id is null for update of h
    ), e as (
      insert into egresos (sede_id, categoria, concepto, proveedor, monto, metodo, registrado_por)
      select ${sede.id}, 'honorarios', 'Honorarios ' || h.mes, h.nombre, h.monto, 'transferencia', ${u.id} from h
      returning id
    )
    update honorarios set egreso_id = (select id from e) where id in (select id from h) and exists (select 1 from e)`);
  revalidatePath("/honorarios");
  revalidatePath("/caja");
}

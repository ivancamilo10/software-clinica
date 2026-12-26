"use server";

/** Paso 10: paquetes de sesiones (catálogo, venta, agenda en serie y anulación). */
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, idsDe, primerError, type ActionState } from "./action-state";
import { gastarSaldo } from "./saldo";
import { requerir } from "./auth";
import { requerirSede } from "./sede";
import { getCajaAbierta } from "./caja";
import { validarTurno } from "./disponibilidad";
import { desdeInputLocal, diaSemana, hoyISO, sumarDias } from "./fechas";
import { filas } from "./facturacion";
import { disponibles, getPackVendido } from "./packs";
import { programarRecordatorios } from "./recordatorios";

const { packs, profesionales, profesionalSedes, turnos } = schema;

const PackSchema = z.object({
  nombre: z.string().trim().min(3, "ponle un nombre").max(120),
  servicioId: z.coerce.number().int().positive("elige el servicio"),
  sesiones: z.coerce.number().int().min(2, "mínimo 2 sesiones").max(60),
  precio: z.coerce.number().positive("precio inválido"),
  vigenciaDias: z.coerce.number().int().min(7).max(365),
});

export async function crearPack(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("convenios");
  const parsed = PackSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [dup] = await db.select({ id: packs.id }).from(packs).where(eq(packs.nombre, d.nombre));
  if (dup) return { error: "Ya existe un paquete con ese nombre." };
  await db.insert(packs).values({ ...d, precio: d.precio.toFixed(2) });
  revalidatePath("/packs");
  return { error: null };
}

export async function alternarPack(fd: FormData) {
  await requerir("convenios");
  await db
    .update(packs)
    .set({ activo: sql`not ${packs.activo}` })
    .where(eq(packs.id, Number(fd.get("id"))));
  revalidatePath("/packs");
}

const VentaSchema = z.object({
  pacienteId: z.coerce.number().int().positive(),
  packId: z.coerce.number().int().positive("elige el paquete"),
  metodo: z.enum(["efectivo", "tarjeta", "transferencia", "saldo"]),
});

/** Vende el paquete: el pago se recibe completo por adelantado y entra a la caja de la sede. */
export async function venderPack(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const sede = await requerirSede();
  const parsed = VentaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [p] = await db.select().from(packs).where(and(eq(packs.id, d.packId), eq(packs.activo, true)));
  if (!p) return { error: "Ese paquete ya no está a la venta." };
  const abierta = await getCajaAbierta(sede.id);
  if (d.metodo === "efectivo" && !abierta) return { error: "Para recibir efectivo, primero abre la caja." };

  // Pago y paquete juntos: o quedan los dos, o ninguno.
  const r = await db.transaction(async (tx) => {
    if (d.metodo === "saldo") {
      const sinSaldo = await gastarSaldo(tx, { pacienteId: d.pacienteId, monto: Number(p.precio), concepto: `Paquete: ${p.nombre}`, pagoId: null, usuarioId: u.id });
      if (sinSaldo) return { error: sinSaldo };
    }
    const [v] = filas<{ id: number }>(
    await tx.execute(sql`
      with pago as (
        insert into pagos (paciente_id, sede_id, concepto, monto, metodo, estado, caja_id)
        values (${d.pacienteId}, ${sede.id}, ${`Paquete: ${p.nombre}`}, ${p.precio}, ${d.metodo}, 'pagado', ${d.metodo === "saldo" ? null : (abierta?.c.id ?? null)})
        returning id
      )
      insert into packs_vendidos (paciente_id, pack_id, sesiones, precio, vence_en, vendido_por, pago_id)
      select ${d.pacienteId}, ${p.id}, ${p.sesiones}, ${p.precio}, ${sumarDias(hoyISO(), p.vigenciaDias)}, ${u.id}, id from pago
      returning id`),
    );
    return { error: null, id: v.id };
  });
  if (r.error !== null) return { error: r.error };
  revalidatePath(`/pacientes/${d.pacienteId}`, "layout");
  revalidatePath("/caja");
  redirect(`/packs/${r.id}`);
}

const SerieSchema = z.object({
  packVendidoId: z.coerce.number().int().positive(),
  profesionalId: z.coerce.number().int().positive("elige quién atiende"),
  desde: z.iso.date("elige desde qué día"),
  hora: z.string().regex(/^\d{2}:\d{2}$/, "elige la hora"),
  cantidad: z.coerce.number().int().min(1).max(60),
});

/**
 * Agenda varias sesiones de una vez (p. ej. lunes, miércoles y viernes a las 8:00).
 * Cada fecha pasa por las mismas reglas de la agenda; las que chocan con un festivo, un bloqueo
 * u otro turno se saltan y se sigue con la siguiente, sin pasar del vencimiento del paquete.
 */
export async function agendarSerie(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("agendar");
  const sede = await requerirSede();
  const parsed = SerieSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const dias = idsDe(fd, "dias").filter((x) => x >= 0 && x <= 6);
  if (!dias.length) return { error: "Elige al menos un día de la semana." };

  const v = await getPackVendido(d.packVendidoId);
  if (!v || v.v.anulado) return { error: "Paquete no encontrado." };
  const libres = disponibles({ sesiones: v.v.sesiones, consumidas: v.consumidas, agendadas: v.agendadas });
  if (libres <= 0) return { error: "Este paquete ya no tiene sesiones por agendar." };
  if (!v.terapeutas.some((t) => t.id === d.profesionalId)) return { error: "Ese profesional no presta este servicio." };
  const [atiende] = await db
    .select({ id: profesionalSedes.profesionalId })
    .from(profesionalSedes)
    .where(and(eq(profesionalSedes.profesionalId, d.profesionalId), eq(profesionalSedes.sedeId, sede.id)));
  if (!atiende) return { error: `Ese profesional no atiende en ${sede.nombre}.` };
  const [pro] = await db.select({ duracion: profesionales.duracionTurno }).from(profesionales).where(eq(profesionales.id, d.profesionalId));

  const objetivo = Math.min(d.cantidad, libres);
  let creadas = 0;
  let omitidas = 0;
  for (let fecha = d.desde; creadas < objetivo && fecha <= v.v.venceEn && fecha <= sumarDias(d.desde, 366); fecha = sumarDias(fecha, 1)) {
    if (!dias.includes(diaSemana(fecha))) continue;
    const inicio = desdeInputLocal(`${fecha}T${d.hora}`);
    if (inicio.getTime() < Date.now()) continue;
    const error = await validarTurno({ profesionalId: d.profesionalId, sedeId: sede.id, inicio, duracion: pro.duracion, sobreturno: false });
    if (error) {
      omitidas++;
      continue;
    }
    const [t] = await db
      .insert(turnos)
      .values({
        pacienteId: v.pacienteId,
        profesionalId: d.profesionalId,
        sedeId: sede.id,
        inicio,
        duracion: pro.duracion,
        motivo: `Sesión de ${v.pack}`,
        servicioId: v.servicioId,
        packVendidoId: v.v.id,
        codigo: randomBytes(16).toString("hex"),
      })
      .returning({ id: turnos.id });
    await programarRecordatorios(t.id, { conConfirmacion: false });
    creadas++;
  }
  if (!creadas) return { error: "No se pudo agendar ninguna sesión: revisa días, hora y horario del profesional (o el vencimiento del paquete)." };
  if (!v.v.profesionalId) await db.update(schema.packsVendidos).set({ profesionalId: d.profesionalId }).where(eq(schema.packsVendidos.id, v.v.id));
  revalidatePath("/agenda");
  redirect(`/packs/${v.v.id}?creadas=${creadas}&omitidas=${omitidas}&faltan=${objetivo - creadas}`);
}

/**
 * Anula un paquete sin sesiones consumidas: anula el pago (devolución) y cancela las sesiones agendadas.
 * Si el pago fue en efectivo y esa caja ya se cerró, no se toca: el arqueo quedó cerrado.
 */
export async function anularPack(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const v = await getPackVendido(Number(fd.get("id")));
  if (!v || v.v.anulado) return { error: "Paquete no encontrado." };
  if (v.consumidas > 0) return { error: "Ya tiene sesiones atendidas: no se puede anular completo." };
  const [cerrada] = filas<{ cerrada: boolean }>(
    await db.execute(sql`select c.cerrada_en is not null as cerrada from pagos p join cajas c on c.id = p.caja_id where p.id = ${v.v.pagoId} and p.metodo = 'efectivo'`),
  );
  if (cerrada?.cerrada) return { error: "El pago en efectivo entró en una caja ya cerrada: registra la devolución como egreso." };
  await db.execute(sql`
    with p as (update packs_vendidos set anulado = true where id = ${v.v.id} and not anulado returning id, pago_id),
    pg as (update pagos set estado = 'anulado' where id in (select pago_id from p) returning id, paciente_id, monto, metodo, concepto),
    dev as (insert into movimientos_saldo (paciente_id, monto, concepto, pago_id, usuario_id) select paciente_id, monto, 'Devolución: ' || concepto, id, ${u.id}::int from pg where metodo = 'saldo')
    update turnos set estado = 'cancelado' where pack_vendido_id in (select id from p) and estado in ('pendiente', 'confirmado')`);
  revalidatePath(`/packs/${v.v.id}`);
  revalidatePath("/caja");
  revalidatePath("/agenda");
  return { error: null };
}

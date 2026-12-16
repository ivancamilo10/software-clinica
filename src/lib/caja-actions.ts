"use server";

/** Paso 6: apertura y cierre de caja (arqueo) y egresos. */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { puedeOperarEnSede, requerirSede } from "./sede";
import { getCajaAbierta, resumenCaja } from "./caja";
import { DENOMINACIONES, totalConteo, type Conteo } from "./arqueo";

const { cajas, egresos } = schema;
const monto = (msg: string) => z.coerce.number({ error: msg }).min(0, msg).max(1_000_000_000, msg);

export async function abrirCaja(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const sede = await requerirSede();
  const parsed = z.object({ montoInicial: monto("indica la base en efectivo (0 o más)") }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  if (await getCajaAbierta(sede.id)) return { error: `Ya hay una caja abierta en ${sede.nombre}.` };
  try {
    await db.insert(cajas).values({ sedeId: sede.id, abiertaPor: u.id, montoInicial: parsed.data.montoInicial.toFixed(2) });
  } catch {
    // El índice único impide dos cajas abiertas aunque dos personas abran a la vez.
    return { error: `Ya hay una caja abierta en ${sede.nombre}.` };
  }
  revalidatePath("/caja");
  redirect("/caja?ok=abierta");
}

/**
 * Cierre con arqueo: se cuenta el efectivo por denominación, el sistema calcula lo esperado
 * y guarda ambos. Si no cuadra, hay que explicar por qué antes de cerrar.
 */
export async function cerrarCaja(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const id = Number(fd.get("cajaId"));
  const [c] = await db.select().from(cajas).where(and(eq(cajas.id, id), isNull(cajas.cerradaEn)));
  if (!c) return { error: "Esa caja ya está cerrada." };
  if (!(await puedeOperarEnSede(c.sedeId))) return { error: "No tienes acceso a esa sede." };

  const conteo: Conteo = {};
  for (const d of DENOMINACIONES) {
    const v = fd.get(`d${d}`);
    if (v === null || v === "") continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 100_000) return { error: `Cantidad inválida en $${d.toLocaleString("es-CO")}.` };
    if (n) conteo[d] = n;
  }
  const contado = totalConteo(conteo);
  const resumen = (await resumenCaja(id))!;
  const diferencia = contado - resumen.efectivoEsperado;
  const observaciones = String(fd.get("observaciones") ?? "").trim().slice(0, 1000);
  if (Math.abs(diferencia) >= 1 && observaciones.length < 5)
    return { error: "El efectivo contado no coincide con el esperado. Escribe en observaciones qué pasó (mín. 5 letras) o vuelve a contar." };

  await db
    .update(cajas)
    .set({
      cerradaPor: u.id,
      cerradaEn: new Date(),
      efectivoEsperado: resumen.efectivoEsperado.toFixed(2),
      efectivoContado: contado.toFixed(2),
      conteo: JSON.stringify(conteo),
      observaciones: observaciones || null,
    })
    .where(and(eq(cajas.id, id), isNull(cajas.cerradaEn)));
  revalidatePath("/caja");
  redirect(`/caja/cierres/${id}`);
}

/* ───────────── Egresos ───────────── */

const EgresoSchema = z.object({
  categoria: z.enum(schema.categoriaEgreso.enumValues),
  concepto: z.string().trim().min(3, "describe el gasto").max(160),
  proveedor: z.string().max(120).optional(),
  monto: z.coerce.number().positive("el monto debe ser mayor a 0").max(1_000_000_000),
  metodo: z.enum(["efectivo", "tarjeta", "transferencia"]),
});

export async function registrarEgreso(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("egresos");
  const sede = await requerirSede();
  const parsed = EgresoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;

  let cajaId: number | null = null;
  if (d.metodo === "efectivo") {
    // El efectivo sale físicamente de la caja: tiene que estar abierta y alcanzar.
    const abierta = await getCajaAbierta(sede.id);
    if (!abierta) return { error: "Para pagar en efectivo, primero abre la caja." };
    const { efectivoEsperado } = (await resumenCaja(abierta.c.id))!;
    if (d.monto > efectivoEsperado) return { error: `En caja sólo debería haber $${efectivoEsperado.toLocaleString("es-CO")} en efectivo.` };
    cajaId = abierta.c.id;
  }
  await db.insert(egresos).values({ ...d, monto: d.monto.toFixed(2), sedeId: sede.id, cajaId, registradoPor: u.id });
  revalidatePath("/caja");
  redirect("/caja?ok=egreso");
}

/** Anula (no borra) un egreso. Si pertenece a una caja ya cerrada, no se toca: el arqueo quedó firmado. */
export async function anularEgreso(fd: FormData) {
  await requerir("egresos");
  const id = Number(fd.get("id"));
  const [e] = await db.select({ e: egresos, cerrada: cajas.cerradaEn }).from(egresos).leftJoin(cajas, eq(egresos.cajaId, cajas.id)).where(eq(egresos.id, id));
  if (!e || e.cerrada || !(await puedeOperarEnSede(e.e.sedeId))) return;
  await db.update(egresos).set({ anulado: true }).where(eq(egresos.id, id));
  revalidatePath("/caja");
}

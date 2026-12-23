"use server";

/** Saldo a favor y tarjetas de regalo. El dinero se cuenta una sola vez: cuando entra. */
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { getCajaAbierta, resumenCaja } from "./caja";
import { gastarSaldo } from "./saldo";
import { puedeOperarEnSede, requerirSede } from "./sede";

const { cajas, egresos, movimientosSaldo, pacientes, pagos, tarjetasRegalo } = schema;

const id = z.coerce.number().int().positive();
const monto = z.coerce.number("escribe el monto").positive("el monto debe ser mayor a 0").max(100_000_000).transform((n) => Math.round(n * 100) / 100);
const metodo = z.enum(["efectivo", "tarjeta", "transferencia"], "elige cómo paga");

const listo = (pacienteId: number): ActionState => {
  revalidatePath(`/pacientes/${pacienteId}`, "layout");
  revalidatePath("/caja");
  return { error: null };
};

async function cajaPara(medio: string) {
  const sede = await requerirSede();
  const abierta = await getCajaAbierta(sede.id);
  return { sedeId: sede.id, cajaId: abierta?.c.id ?? null, error: medio === "efectivo" && !abierta ? "Para mover efectivo, primero abre la caja." : null };
}

export async function recibirAnticipo(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const d = z.object({ pacienteId: id, monto, metodo }).safeParse(formToObject(fd));
  if (!d.success) return { error: primerError(d.error) };
  const { pacienteId } = d.data;
  const c = await cajaPara(d.data.metodo);
  if (c.error) return { error: c.error };
  const valor = d.data.monto.toFixed(2);
  await db.transaction(async (tx) => {
    const [p] = await tx.insert(pagos).values({ pacienteId, sedeId: c.sedeId, cajaId: c.cajaId, concepto: "Anticipo a saldo a favor", monto: valor, metodo: d.data.metodo, estado: "pagado" }).returning({ id: pagos.id });
    await tx.insert(movimientosSaldo).values({ pacienteId, monto: valor, concepto: "Anticipo recibido", pagoId: p.id, usuarioId: u.id });
  });
  return listo(pacienteId);
}

/** Devuelve dinero al paciente: baja el saldo y queda como egreso. */
export async function devolverSaldo(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const d = z.object({ pacienteId: id, monto, metodo }).safeParse(formToObject(fd));
  if (!d.success) return { error: primerError(d.error) };
  const c = await cajaPara(d.data.metodo);
  if (c.error) return { error: c.error };
  if (d.data.metodo === "efectivo" && d.data.monto > (await resumenCaja(c.cajaId!))!.efectivoEsperado) return { error: "No hay suficiente efectivo en la caja para esta devolución." };
  const error = await db.transaction(async (tx) => {
    const sinSaldo = await gastarSaldo(tx, { pacienteId: d.data.pacienteId, monto: d.data.monto, concepto: "Devolución al paciente", pagoId: null, usuarioId: u.id });
    if (sinSaldo) return sinSaldo;
    const [p] = await tx.select({ n: pacientes.nombres, a: pacientes.apellidos }).from(pacientes).where(eq(pacientes.id, d.data.pacienteId));
    await tx.insert(egresos).values({ sedeId: c.sedeId, cajaId: d.data.metodo === "efectivo" ? c.cajaId : null, categoria: "otros", concepto: `Devolución de saldo a ${p.n} ${p.a}`.slice(0, 160), monto: d.data.monto.toFixed(2), metodo: d.data.metodo, registradoPor: u.id });
    return null;
  });
  return error ? { error } : listo(d.data.pacienteId);
}

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin O, 0, I, 1 ni L: se dictan por teléfono
const nuevoCodigo = () => Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join("");

export async function venderTarjeta(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const d = z.object({ pacienteId: id, monto, metodo, para: z.string("escribe para quién es").trim().min(2, "escribe para quién es").max(80), mensaje: z.string().trim().max(200).optional() }).safeParse(formToObject(fd));
  if (!d.success) return { error: primerError(d.error) };
  const c = await cajaPara(d.data.metodo);
  if (c.error) return { error: c.error };
  const { pacienteId, para, mensaje } = d.data;
  const valor = d.data.monto.toFixed(2);
  await db.transaction(async (tx) => {
    const [p] = await tx.insert(pagos).values({ pacienteId, sedeId: c.sedeId, cajaId: c.cajaId, concepto: `Tarjeta de regalo para ${para}`, monto: valor, metodo: d.data.metodo, estado: "pagado" }).returning({ id: pagos.id });
    await tx.insert(tarjetasRegalo).values({ codigo: nuevoCodigo(), monto: valor, compradorId: pacienteId, para, mensaje: mensaje || null, pagoId: p.id, vendidaPor: u.id });
  });
  return listo(pacienteId);
}

export async function canjearTarjeta(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const d = z.object({ pacienteId: id, codigo: z.string("escribe el código").transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "")).pipe(z.string().length(8, "el código tiene 8 letras y números")) }).safeParse(formToObject(fd));
  if (!d.success) return { error: primerError(d.error) };
  const { pacienteId, codigo } = d.data;
  const error = await db.transaction(async (tx) => {
    const [t] = await tx.select().from(tarjetasRegalo).where(eq(tarjetasRegalo.codigo, codigo)).for("update");
    if (!t) return "No existe una tarjeta con ese código.";
    if (t.anulada) return "Esa tarjeta está anulada.";
    if (t.canjeadaEn) return "Esa tarjeta ya se usó.";
    await tx.update(tarjetasRegalo).set({ canjeadaPor: pacienteId, canjeadaEn: new Date() }).where(eq(tarjetasRegalo.id, t.id));
    await tx.insert(movimientosSaldo).values({ pacienteId, monto: t.monto, concepto: `Tarjeta de regalo ${codigo}`, tarjetaId: t.id, usuarioId: u.id });
    return null;
  });
  return error ? { error } : listo(pacienteId);
}

/** Sólo si nadie la ha usado. El cobro queda anulado; el efectivo de una caja cerrada se devuelve como egreso. */
export async function anularTarjeta(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("caja");
  const n = id.safeParse(fd.get("id"));
  if (!n.success) return { error: "Tarjeta no encontrada." };
  const [t] = await db
    .select({ t: tarjetasRegalo, metodo: pagos.metodo, sedeId: pagos.sedeId, cerrada: cajas.cerradaEn })
    .from(tarjetasRegalo)
    .innerJoin(pagos, eq(pagos.id, tarjetasRegalo.pagoId))
    .leftJoin(cajas, eq(cajas.id, pagos.cajaId))
    .where(eq(tarjetasRegalo.id, n.data));
  if (!t || !(await puedeOperarEnSede(t.sedeId))) return { error: "Tarjeta no encontrada en tu sede." };
  if (t.metodo === "efectivo" && t.cerrada) return { error: "Se pagó en efectivo en una caja ya cerrada: cárgala al saldo del comprador y devuélvelo desde ahí." };
  const ok = await db.transaction(async (tx) => {
    const [x] = await tx.update(tarjetasRegalo).set({ anulada: true }).where(and(eq(tarjetasRegalo.id, n.data), isNull(tarjetasRegalo.canjeadaEn), eq(tarjetasRegalo.anulada, false))).returning({ pagoId: tarjetasRegalo.pagoId });
    if (x) await tx.update(pagos).set({ estado: "anulado" }).where(eq(pagos.id, x.pagoId));
    return !!x;
  });
  return ok ? listo(t.t.compradorId) : { error: "Esa tarjeta ya se usó o ya estaba anulada." };
}

import "server-only";
import { and, desc, eq, gte, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import { rangoDia } from "./fechas";

const { cajas, egresos, pagos, usuarios, pacientes } = schema;
const cerro = alias(usuarios, "cerro");

/** La caja abierta de la sede (o null). */
export async function getCajaAbierta(sedeId: number) {
  const [c] = await db
    .select({ c: cajas, abrio: usuarios.nombre })
    .from(cajas)
    .innerJoin(usuarios, eq(cajas.abiertaPor, usuarios.id))
    .where(and(eq(cajas.sedeId, sedeId), isNull(cajas.cerradaEn)));
  return c ?? null;
}

/**
 * Lo que pasó por una caja: cobros por método y egresos.
 * Efectivo esperado = base inicial + cobros en efectivo − egresos en efectivo.
 */
export async function resumenCaja(cajaId: number) {
  const [[fila], porMetodo, gastos] = await Promise.all([
    db
      .select({ c: cajas, abrio: usuarios.nombre, cerro: cerro.nombre })
      .from(cajas)
      .innerJoin(usuarios, eq(cajas.abiertaPor, usuarios.id))
      .leftJoin(cerro, eq(cajas.cerradaPor, cerro.id))
      .where(eq(cajas.id, cajaId)),
    db
      .select({ metodo: pagos.metodo, total: sql<number>`sum(${pagos.monto})::float`, n: sql<number>`count(*)::int` })
      .from(pagos)
      .where(and(eq(pagos.cajaId, cajaId), eq(pagos.estado, "pagado")))
      .groupBy(pagos.metodo),
    db
      .select()
      .from(egresos)
      .where(and(eq(egresos.cajaId, cajaId), eq(egresos.anulado, false)))
      .orderBy(egresos.fecha),
  ]);
  if (!fila) return null;
  const cobrado = (m: string) => porMetodo.find((p) => p.metodo === m)?.total ?? 0;
  const egresosEfectivo = gastos.filter((g) => g.metodo === "efectivo").reduce((a, g) => a + Number(g.monto), 0);
  const base = Number(fila.c.montoInicial);
  return {
    ...fila,
    porMetodo,
    egresos: gastos,
    base,
    efectivoCobrado: cobrado("efectivo"),
    egresosEfectivo,
    efectivoEsperado: base + cobrado("efectivo") - egresosEfectivo,
  };
}

/** Cierres anteriores de la sede, con su diferencia (sobrante + / faltante −). */
export async function listCierres(sedeId: number) {
  return db
    .select({
      c: cajas,
      abrio: usuarios.nombre,
      cerro: cerro.nombre,
      diferencia: sql<number>`(${cajas.efectivoContado} - ${cajas.efectivoEsperado})::float`,
      cobrado: sql<number>`(select coalesce(sum(${pagos.monto}), 0)::float from ${pagos} where ${pagos.cajaId} = ${cajas.id} and ${pagos.estado} = 'pagado')`,
    })
    .from(cajas)
    .innerJoin(usuarios, eq(cajas.abiertaPor, usuarios.id))
    .leftJoin(cerro, eq(cajas.cerradaPor, cerro.id))
    .where(and(eq(cajas.sedeId, sedeId), isNotNull(cajas.cerradaEn)))
    .orderBy(desc(cajas.abiertaEn))
    .limit(60);
}

/** Egresos de un mes en la sede. */
export async function getEgresosMes(mes: string /* YYYY-MM */, sedeId: number) {
  const [y, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const lista = await db
    .select({ e: egresos, cajaCerrada: sql<boolean>`${cajas.cerradaEn} is not null` })
    .from(egresos)
    .leftJoin(cajas, eq(egresos.cajaId, cajas.id))
    .where(and(eq(egresos.sedeId, sedeId), gte(egresos.fecha, rangoDia(`${mes}-01`).inicio), lt(egresos.fecha, rangoDia(`${sig}-01`).inicio)))
    .orderBy(desc(egresos.fecha));
  const total = lista.filter(({ e }) => !e.anulado).reduce((a, { e }) => a + Number(e.monto), 0);
  return { lista, total };
}

/** Para el reporte de cierre: cobros de la caja con el nombre del paciente. */
export async function cobrosDeCaja(cajaId: number) {
  return db
    .select({ p: pagos, paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}` })
    .from(pagos)
    .innerJoin(pacientes, eq(pagos.pacienteId, pacientes.id))
    .where(and(eq(pagos.cajaId, cajaId), eq(pagos.estado, "pagado")))
    .orderBy(pagos.fecha);
}

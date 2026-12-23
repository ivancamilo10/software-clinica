import "server-only";
import { connection } from "next/server";
import { and, asc, eq, gt, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { aMinutos, hoyISO, horaHHMM } from "./fechas";
import { turnoVigente } from "./disponibilidad";

const { salas, servicioSalas, turnos, bloqueos, sedes, servicios } = schema;

export async function listSalas(sedeId?: number, soloActivas = true) {
  await connection();
  return db
    .select({ s: salas, sede: sedes.nombre, servicios: sql<number>`(select count(*)::int from servicio_salas ss where ss.sala_id = ${salas.id})` })
    .from(salas)
    .innerJoin(sedes, eq(salas.sedeId, sedes.id))
    .where(and(sedeId ? eq(salas.sedeId, sedeId) : undefined, soloActivas ? eq(salas.activa, true) : undefined))
    .orderBy(asc(sedes.nombre), asc(salas.nombre));
}

/** Salas de la sede donde se puede hacer el servicio (sin restricción configurada: todas). */
export async function salasCompatibles(sedeId: number, servicioId?: number | null) {
  const [todas, permitidas] = await Promise.all([
    db.select({ id: salas.id, nombre: salas.nombre }).from(salas).where(and(eq(salas.sedeId, sedeId), eq(salas.activa, true))).orderBy(asc(salas.nombre)),
    servicioId ? db.select({ salaId: servicioSalas.salaId }).from(servicioSalas).where(eq(servicioSalas.servicioId, servicioId)) : [],
  ]);
  const ids = new Set(permitidas.map((p) => p.salaId));
  return ids.size ? todas.filter((s) => ids.has(s.id)) : todas;
}

/** Cuáles de estas salas están libres en ese rato (sin citas ni mantenimiento). */
export async function salasLibres(ids: number[], inicio: Date, duracion: number, excepto?: number) {
  if (!ids.length) return [];
  const fin = new Date(inicio.getTime() + duracion * 60_000);
  const fecha = hoyISO(inicio);
  const desde = aMinutos(horaHHMM(inicio));
  const [ocupadas, enMantenimiento] = await Promise.all([
    db
      .select({ salaId: turnos.salaId })
      .from(turnos)
      .where(and(inArray(turnos.salaId, ids), turnoVigente, lt(turnos.inicio, fin), gt(sql`${turnos.inicio} + (${turnos.duracion} * interval '1 minute')`, inicio), excepto ? sql`${turnos.id} <> ${excepto}` : undefined)),
    db.select().from(bloqueos).where(and(eq(bloqueos.tipo, "sala"), inArray(bloqueos.salaId, ids), lte(bloqueos.desde, fecha), gte(bloqueos.hasta, fecha))),
  ]);
  const no = new Set(ocupadas.map((o) => o.salaId));
  for (const b of enMantenimiento) if (!b.horaDesde || (aMinutos(b.horaDesde) < desde + duracion && aMinutos(b.horaHasta ?? "23:59") > desde)) no.add(b.salaId);
  return ids.filter((id) => !no.has(id));
}

/** Servicios con sus salas, consentimiento y duración (catálogo de la consulta). */
export async function serviciosConSalas() {
  await connection();
  const [lista, relaciones] = await Promise.all([db.select().from(servicios).orderBy(asc(servicios.nombre)), db.select().from(servicioSalas)]);
  return lista.map((s) => ({ ...s, salaIds: relaciones.filter((r) => r.servicioId === s.id).map((r) => r.salaId) }));
}

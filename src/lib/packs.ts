import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hoyISO } from "./fechas";

const { especialidades, packs, packsVendidos, pacientes, profesionales, servicios, sedes, turnos } = schema;

/**
 * Uso de un paquete, contado con sus turnos:
 * - consumidas: atendidas + ausentes (la sesión a la que no vino sin avisar se pierde),
 * - agendadas: turnos futuros aún no atendidos,
 * - disponibles: lo que queda por agendar. Cancelar un turno devuelve la sesión.
 */
const uso = {
  consumidas: sql<number>`(select count(*)::int from ${turnos} where ${turnos.packVendidoId} = ${packsVendidos.id} and ${turnos.estado} in ('atendido', 'ausente'))`,
  ausentes: sql<number>`(select count(*)::int from ${turnos} where ${turnos.packVendidoId} = ${packsVendidos.id} and ${turnos.estado} = 'ausente')`,
  agendadas: sql<number>`(select count(*)::int from ${turnos} where ${turnos.packVendidoId} = ${packsVendidos.id} and ${turnos.estado} in ('pendiente', 'confirmado', 'en_sala'))`,
};

export type UsoPack = { sesiones: number; consumidas: number; agendadas: number };
export const disponibles = (p: UsoPack) => p.sesiones - p.consumidas - p.agendadas;

export async function getCatalogoPacks() {
  await connection();
  return db
    .select({ p: packs, servicio: servicios.nombre, codigo: servicios.codigo })
    .from(packs)
    .innerJoin(servicios, eq(packs.servicioId, servicios.id))
    .orderBy(desc(packs.activo), asc(packs.nombre));
}

const columnasVendido = {
  v: packsVendidos,
  pack: packs.nombre,
  servicioId: packs.servicioId,
  paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`,
  terapeuta: profesionales.nombre,
  ...uso,
};

export async function packsDePaciente(pacienteId: number) {
  await connection();
  return db
    .select(columnasVendido)
    .from(packsVendidos)
    .innerJoin(packs, eq(packsVendidos.packId, packs.id))
    .innerJoin(pacientes, eq(packsVendidos.pacienteId, pacientes.id))
    .leftJoin(profesionales, eq(packsVendidos.profesionalId, profesionales.id))
    .where(eq(packsVendidos.pacienteId, pacienteId))
    .orderBy(desc(packsVendidos.vendidoEn));
}

/** Paquetes en curso: no anulados, sin vencer o con sesiones agendadas. */
export async function packsEnCurso() {
  await connection();
  return db
    .select(columnasVendido)
    .from(packsVendidos)
    .innerJoin(packs, eq(packsVendidos.packId, packs.id))
    .innerJoin(pacientes, eq(packsVendidos.pacienteId, pacientes.id))
    .leftJoin(profesionales, eq(packsVendidos.profesionalId, profesionales.id))
    .where(and(eq(packsVendidos.anulado, false), sql`(${packsVendidos.venceEn} >= ${hoyISO()} or ${uso.agendadas} > 0)`))
    .orderBy(asc(packsVendidos.venceEn))
    .limit(100);
}

export async function getPackVendido(id: number) {
  await connection();
  const [v] = await db
    .select({ ...columnasVendido, pacienteId: pacientes.id, sesionesPack: packs.sesiones, especialidadId: servicios.especialidadId, servicio: servicios.nombre })
    .from(packsVendidos)
    .innerJoin(packs, eq(packsVendidos.packId, packs.id))
    .innerJoin(servicios, eq(packs.servicioId, servicios.id))
    .innerJoin(pacientes, eq(packsVendidos.pacienteId, pacientes.id))
    .leftJoin(profesionales, eq(packsVendidos.profesionalId, profesionales.id))
    .where(eq(packsVendidos.id, id));
  if (!v) return null;
  const [sesionesLista, terapeutas] = await Promise.all([
    db
      .select({ t: turnos, profesional: profesionales.nombre, sede: sedes.nombre })
      .from(turnos)
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
      .where(eq(turnos.packVendidoId, id))
      .orderBy(asc(turnos.inicio)),
    // Quienes pueden dar el servicio: los de su especialidad (o todos si el servicio no tiene).
    db
      .select({ id: profesionales.id, nombre: profesionales.nombre, especialidad: especialidades.nombre })
      .from(profesionales)
      .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
      .where(and(eq(profesionales.activo, true), v.especialidadId ? eq(profesionales.especialidadId, v.especialidadId) : undefined))
      .orderBy(asc(profesionales.nombre)),
  ]);
  return { ...v, sesionesLista, terapeutas };
}

/** Packs activos para vender (catálogo). */
export async function packsParaVender() {
  return db
    .select({ id: packs.id, nombre: packs.nombre, precio: packs.precio, sesiones: packs.sesiones, vigenciaDias: packs.vigenciaDias })
    .from(packs)
    .where(eq(packs.activo, true))
    .orderBy(asc(packs.nombre));
}

/** Servicios que se pueden empaquetar. */
export async function serviciosParaPacks() {
  return db
    .select({ id: servicios.id, codigo: servicios.codigo, nombre: servicios.nombre })
    .from(servicios)
    .where(or(eq(servicios.activo, true), isNull(servicios.activo)))
    .orderBy(asc(servicios.nombre));
}

import "server-only";
import { and, asc, desc, eq, gte, ilike, isNull, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
const { servicios, tarifas, pacientes, especialidades } = schema;

/** Tarifa vigente de un servicio para un plan (null = particular) en una fecha. */
export async function tarifaVigente(servicioId: number, planId: number | null, fecha: string) {
  const [t] = await db
    .select()
    .from(tarifas)
    .where(
      and(
        eq(tarifas.servicioId, servicioId),
        planId ? eq(tarifas.planId, planId) : isNull(tarifas.planId),
        lte(tarifas.vigenteDesde, fecha),
        or(isNull(tarifas.vigenteHasta), gte(tarifas.vigenteHasta, fecha)),
      ),
    )
    .orderBy(desc(tarifas.vigenteDesde))
    .limit(1);
  return t ?? null;
}
export type Liquidacion = {
  servicio: { id: number; codigo: string; nombre: string };
  precio: number;
  paciente: number;
  cobertura: "Particular";
};

export async function liquidar(servicioId: number, pacienteId: number, fecha: string): Promise<Liquidacion | { error: string }> {
  const [s] = await db.select({ id: servicios.id, codigo: servicios.codigo, nombre: servicios.nombre }).from(servicios).where(eq(servicios.id, servicioId));
  if (!s) return { error: "Servicio no encontrado." };
  const [p] = await db.select({ id: pacientes.id }).from(pacientes).where(eq(pacientes.id, pacienteId));
  if (!p) return { error: "Paciente no encontrado." };
  const t = await tarifaVigente(s.id, null, fecha);
  if (!t) return { error: `"${s.nombre}" no tiene tarifa particular vigente. Cárgala en Servicios y precios.` };
  const precio = Number(t.precio);
  return { servicio: s, precio, paciente: precio, cobertura: "Particular" };
}

/** Servicios que puede prestar un profesional de esa especialidad (los suyos y los generales). */
export async function serviciosPara(especialidadId: number) {
  return db
    .select({ id: servicios.id, codigo: servicios.codigo, duracion: servicios.duracion, nombre: servicios.nombre, especialidadId: servicios.especialidadId })
    .from(servicios)
    .where(and(eq(servicios.activo, true), or(eq(servicios.especialidadId, especialidadId), isNull(servicios.especialidadId))))
    .orderBy(sql`${servicios.especialidadId} is null`, asc(servicios.codigo));
}

/** La consulta "típica" de una especialidad: lo que se cobra si el turno no dice otro servicio. */
export async function servicioPorDefecto(especialidadId: number) {
  const [s] = await db
    .select({ id: servicios.id })
    .from(servicios)
    .where(
      and(
        eq(servicios.activo, true),
        ilike(servicios.nombre, "consulta%"),
        or(eq(servicios.especialidadId, especialidadId), isNull(servicios.especialidadId)),
      ),
    )
    .orderBy(sql`${servicios.especialidadId} is null`, asc(servicios.codigo))
    .limit(1);
  return s?.id ?? null;
}

/** Tarifario particular: cada servicio con su precio vigente y el próximo programado. */
export async function getTarifario(fecha: string) {
  const [svs, ts] = await Promise.all([
    db
      .select({ s: servicios, especialidad: especialidades.nombre })
      .from(servicios)
      .leftJoin(especialidades, eq(servicios.especialidadId, especialidades.id))
      .orderBy(asc(servicios.codigo)),
    db
      .select()
      .from(tarifas)
      .where(isNull(tarifas.planId))
      .orderBy(asc(tarifas.vigenteDesde)),
  ]);
  return svs.map(({ s, especialidad }) => {
    const propias = ts.filter((t) => t.servicioId === s.id);
    const vigente = propias.findLast((t) => t.vigenteDesde <= fecha && (!t.vigenteHasta || t.vigenteHasta >= fecha)) ?? null;
    const proxima = propias.find((t) => t.vigenteDesde > fecha) ?? null;
    return { s, especialidad, vigente, proxima, historial: propias.length };
  });
}

import "server-only";
import { and, asc, desc, eq, gte, ilike, isNull, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { repartir } from "./copago";

export { repartir };

const { aseguradoras, planes, servicios, tarifas, pacientes, especialidades } = schema;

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
  paciente: number; // lo que paga el paciente en caja
  aseguradora: number; // lo que se le cobra (factura) a la aseguradora
  aseguradoraId: number | null;
  cobertura: string; // "Sura EPS · Contributivo A" o "Particular"
  cubierto: boolean; // false si es particular o el plan no cubre ese servicio
};

/**
 * Cuánto cuesta un servicio para un paciente en una fecha y quién paga qué.
 * Si el plan del paciente no tiene tarifa para ese servicio, se cobra como particular.
 */
export async function liquidar(servicioId: number, pacienteId: number, fecha: string): Promise<Liquidacion | { error: string }> {
  const [s] = await db.select({ id: servicios.id, codigo: servicios.codigo, nombre: servicios.nombre }).from(servicios).where(eq(servicios.id, servicioId));
  if (!s) return { error: "Servicio no encontrado." };
  const [cob] = await db
    .select({ plan: planes, aseguradora: aseguradoras })
    .from(pacientes)
    .innerJoin(planes, eq(pacientes.planId, planes.id))
    .innerJoin(aseguradoras, eq(planes.aseguradoraId, aseguradoras.id))
    .where(eq(pacientes.id, pacienteId));

  if (cob && cob.plan.activo && cob.aseguradora.activa) {
    const t = await tarifaVigente(s.id, cob.plan.id, fecha);
    if (t) {
      const precio = Number(t.precio);
      const parte = repartir(precio, Number(cob.plan.copagoFijo), cob.plan.copagoPorcentaje);
      return {
        servicio: s,
        precio,
        ...parte,
        aseguradoraId: parte.aseguradora > 0 ? cob.aseguradora.id : null,
        cobertura: `${cob.aseguradora.nombre} · ${cob.plan.nombre}`,
        cubierto: true,
      };
    }
  }
  const t = await tarifaVigente(s.id, null, fecha);
  if (!t) return { error: `"${s.nombre}" no tiene tarifa particular vigente. Cárgala en Convenios y tarifas.` };
  const precio = Number(t.precio);
  return {
    servicio: s,
    precio,
    paciente: precio,
    aseguradora: 0,
    aseguradoraId: null,
    cobertura: cob ? `Particular (${cob.aseguradora.nombre} · ${cob.plan.nombre} no lo cubre)` : "Particular",
    cubierto: false,
  };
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

/* ───────────── Pantalla de convenios ───────────── */

export async function getConvenios() {
  const [ases, pls, uso] = await Promise.all([
    db.select().from(aseguradoras).orderBy(asc(aseguradoras.nombre)),
    db.select().from(planes).orderBy(asc(planes.nombre)),
    db.select({ planId: pacientes.planId, n: sql<number>`count(*)::int` }).from(pacientes).groupBy(pacientes.planId),
  ]);
  const pacientesDe = (planId: number | null) => uso.find((u) => u.planId === planId)?.n ?? 0;
  return {
    aseguradoras: ases.map((a) => ({
      a,
      planes: pls.filter((p) => p.aseguradoraId === a.id).map((p) => ({ p, pacientes: pacientesDe(p.id) })),
    })),
    particulares: pacientesDe(null),
  };
}

/** Tarifario de un plan (null = particular): cada servicio con su precio vigente y el próximo programado. */
export async function getTarifario(planId: number | null, fecha: string) {
  const [svs, ts] = await Promise.all([
    db
      .select({ s: servicios, especialidad: especialidades.nombre })
      .from(servicios)
      .leftJoin(especialidades, eq(servicios.especialidadId, especialidades.id))
      .orderBy(asc(servicios.codigo)),
    db
      .select()
      .from(tarifas)
      .where(planId ? eq(tarifas.planId, planId) : isNull(tarifas.planId))
      .orderBy(asc(tarifas.vigenteDesde)),
  ]);
  return svs.map(({ s, especialidad }) => {
    const propias = ts.filter((t) => t.servicioId === s.id);
    const vigente = propias.findLast((t) => t.vigenteDesde <= fecha && (!t.vigenteHasta || t.vigenteHasta >= fecha)) ?? null;
    const proxima = propias.find((t) => t.vigenteDesde > fecha) ?? null;
    return { s, especialidad, vigente, proxima, historial: propias.length };
  });
}

/** Planes activos agrupados por aseguradora (para el formulario del paciente). */
export async function planesParaSelect() {
  return db
    .select({ id: planes.id, nombre: planes.nombre, aseguradora: aseguradoras.nombre })
    .from(planes)
    .innerJoin(aseguradoras, eq(planes.aseguradoraId, aseguradoras.id))
    .where(and(eq(planes.activo, true), eq(aseguradoras.activa, true)))
    .orderBy(asc(aseguradoras.nombre), asc(planes.nombre));
}

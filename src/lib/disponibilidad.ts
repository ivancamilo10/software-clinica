import "server-only";
import { connection } from "next/server";
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { aMinutos, deMinutos, desdeInputLocal, diaSemana, DIAS, hoyISO, horaHHMM, rangoDia, sumarDias } from "./fechas";

const { horarios, bloqueos, turnos, profesionales, pacientes, profesionalSedes, sedes } = schema;

/** Citas que ocupan agenda: ni canceladas ni movidas a otra hora. */
export const turnoVigente = notInArray(turnos.estado, ["cancelado", "reprogramado"]);

/* ───────────── Bloqueos ───────────── */

/** Condición: bloqueos que afectan a (sede, profesional). Feriados afectan a todos. */
const afecta = (sedeId: number, profesionalId?: number) =>
  or(
    eq(bloqueos.tipo, "feriado"),
    and(eq(bloqueos.tipo, "cierre_sede"), eq(bloqueos.sedeId, sedeId)),
    profesionalId ? and(eq(bloqueos.tipo, "licencia"), eq(bloqueos.profesionalId, profesionalId)) : undefined,
  );

export async function bloqueoDelDia(fecha: string, sedeId: number, profesionalId?: number) {
  const [b] = await db
    .select()
    .from(bloqueos)
    .where(and(lte(bloqueos.desde, fecha), gte(bloqueos.hasta, fecha), isNull(bloqueos.horaDesde), afecta(sedeId, profesionalId)))
    .limit(1);
  return b ?? null;
}

/** Franjas bloqueadas dentro de un día (reunión, congreso de media jornada…), en minutos. */
export async function franjasBloqueadas(fecha: string, sedeId: number, profesionalId?: number) {
  const lista = await db
    .select()
    .from(bloqueos)
    .where(and(lte(bloqueos.desde, fecha), gte(bloqueos.hasta, fecha), isNotNull(bloqueos.horaDesde), afecta(sedeId, profesionalId)));
  return lista.map((b) => ({ desde: aMinutos(b.horaDesde!), hasta: aMinutos(b.horaHasta ?? "23:59"), motivo: b.motivo }));
}

/* ───────────── Huecos libres de un día ───────────── */

export type Slot = { hora: string; valor: string; estado: "libre" | "ocupado" | "pasado" };

/**
 * Agenda "por huecos": a partir de los horarios del profesional en la sede, parte cada bloque
 * en turnos de `duracionTurno` minutos y marca cuáles están libres.
 * Los turnos ocupados se miran en TODAS las sedes (un médico no está en dos lugares a la vez).
 */
export async function getDisponibilidad(profesionalId: number, sedeId: number, fecha: string, duracionServicio?: number | null, horaExtra?: string) {
  await connection();
  const { inicio, fin } = rangoDia(fecha);
  const [[pro], bloques, bloqueo, franjas, ocupados] = await Promise.all([
    db.select({ duracion: profesionales.duracionTurno, maxSobreturnos: profesionales.maxSobreturnos }).from(profesionales).where(eq(profesionales.id, profesionalId)),
    db
      .select({ desde: horarios.horaInicio, hasta: horarios.horaFin })
      .from(horarios)
      .where(and(eq(horarios.profesionalId, profesionalId), eq(horarios.sedeId, sedeId), eq(horarios.diaSemana, diaSemana(fecha))))
      .orderBy(asc(horarios.horaInicio)),
    bloqueoDelDia(fecha, sedeId, profesionalId),
    franjasBloqueadas(fecha, sedeId, profesionalId),
    db
      .select({ inicio: turnos.inicio, duracion: turnos.duracion, sobreturno: turnos.sobreturno })
      .from(turnos)
      .where(and(eq(turnos.profesionalId, profesionalId), turnoVigente, gte(turnos.inicio, inicio), lt(turnos.inicio, fin))),
  ]);
  if (!pro) return null;

  const ahora = Date.now();
  const duracion = duracionServicio || pro.duracion; // un procedimiento largo necesita un hueco más largo
  const slots: Slot[] = [];
  for (const b of bloques) {
    const minutos: number[] = [];
    for (let m = aMinutos(b.desde); m + duracion <= aMinutos(b.hasta); m += pro.duracion) minutos.push(m);
    // Una hora que se liberó puede no caer en los turnos regulares: se ofrece igual.
    const extra = horaExtra ? aMinutos(horaExtra) : -1;
    if (extra >= aMinutos(b.desde) && extra + duracion <= aMinutos(b.hasta) && !minutos.includes(extra)) minutos.push(extra);
    for (const m of minutos.sort((x, y) => x - y)) {
      const hora = deMinutos(m);
      const valor = `${fecha}T${hora}`;
      const ini = desdeInputLocal(valor).getTime();
      const finSlot = ini + duracion * 60_000;
      const choca = ocupados.some((t) => t.inicio.getTime() < finSlot && t.inicio.getTime() + t.duracion * 60_000 > ini) || franjas.some((f) => f.desde < m + duracion && f.hasta > m);
      slots.push({ hora, valor, estado: ini < ahora ? "pasado" : choca ? "ocupado" : "libre" });
    }
  }
  return {
    duracion,
    maxSobreturnos: pro.maxSobreturnos,
    sobreturnosUsados: ocupados.filter((t) => t.sobreturno).length,
    bloques,
    bloqueo,
    slots,
  };
}

/** Para una sede sin huecos ese día: qué días atiende allí, cuál es el próximo y en qué otras sedes está. */
export async function proximoConHorario(profesionalId: number, sedeId: number, desde: string) {
  const filas = await db
    .select({ dia: horarios.diaSemana, sedeId: horarios.sedeId, sede: sedes.nombre })
    .from(horarios)
    .innerJoin(sedes, eq(horarios.sedeId, sedes.id))
    .where(eq(horarios.profesionalId, profesionalId));
  const aqui = new Set(filas.filter((f) => f.sedeId === sedeId).map((f) => f.dia));
  let fecha: string | null = null;
  for (let i = 1; i <= 60 && aqui.size && !fecha; i++) {
    const f = sumarDias(desde, i);
    if (aqui.has(diaSemana(f)) && !(await bloqueoDelDia(f, sedeId, profesionalId))) fecha = f;
  }
  return {
    dias: [1, 2, 3, 4, 5, 6, 0].filter((d) => aqui.has(d)).map((d) => DIAS[d].toLowerCase()),
    fecha,
    otrasSedes: [...new Set(filas.filter((f) => f.sedeId !== sedeId).map((f) => f.sede))],
  };
}

/* ───────────── Validación al reservar ───────────── */

/**
 * Reglas de una agenda real. Devuelve el motivo del rechazo o null si el turno es válido.
 * 1. El día no está bloqueado (feriado, cierre de sede, licencia del profesional).
 * 2. El turno cae completo dentro de un horario del profesional EN ESA SEDE.
 * 3. No se superpone con otro turno del profesional (en ninguna sede)…
 * 4. …salvo que sea un sobreturno, que tiene un cupo máximo por día.
 */
export async function validarTurno(t: { profesionalId: number; sedeId: number; inicio: Date; duracion: number; sobreturno: boolean; excepto?: number }) {
  const fecha = hoyISO(t.inicio);
  const desde = aMinutos(horaHHMM(t.inicio));
  const hasta = desde + t.duracion;

  const bloqueo = await bloqueoDelDia(fecha, t.sedeId, t.profesionalId);
  if (bloqueo) return `Ese día no se atiende: ${bloqueo.motivo}.`;

  const franja = (await franjasBloqueadas(fecha, t.sedeId, t.profesionalId)).find((f) => f.desde < hasta && f.hasta > desde);
  if (franja) return `Esa franja está bloqueada: ${franja.motivo}.`;

  const bloques = await db
    .select({ desde: horarios.horaInicio, hasta: horarios.horaFin })
    .from(horarios)
    .where(and(eq(horarios.profesionalId, t.profesionalId), eq(horarios.sedeId, t.sedeId), eq(horarios.diaSemana, diaSemana(fecha))))
    .orderBy(asc(horarios.horaInicio));
  const dentro = bloques.some((b) => aMinutos(b.desde) <= desde && hasta <= aMinutos(b.hasta));
  if (!dentro) {
    const dia = DIAS[diaSemana(fecha)].toLowerCase();
    return bloques.length
      ? `Fuera del horario de atención. El ${dia} atiende en esta sede de ${bloques.map((b) => `${b.desde} a ${b.hasta}`).join(" y de ")}.`
      : `Ese profesional no atiende los ${dia} en esta sede.`;
  }

  const fin = new Date(t.inicio.getTime() + t.duracion * 60_000);
  const { inicio: d0, fin: d1 } = rangoDia(fecha);
  if (t.sobreturno) {
    const [[pro], [{ n }]] = await Promise.all([
      db.select({ max: profesionales.maxSobreturnos }).from(profesionales).where(eq(profesionales.id, t.profesionalId)),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(turnos)
        .where(and(eq(turnos.profesionalId, t.profesionalId), eq(turnos.sobreturno, true), turnoVigente, gte(turnos.inicio, d0), lt(turnos.inicio, d1))),
    ]);
    if (n >= (pro?.max ?? 0)) return `Ya se usaron los ${pro?.max ?? 0} sobreturnos permitidos ese día para este profesional.`;
    return null;
  }

  const [choque] = await db
    .select({ id: turnos.id })
    .from(turnos)
    .where(
      and(
        eq(turnos.profesionalId, t.profesionalId),
        turnoVigente,
        t.excepto ? sql`${turnos.id} <> ${t.excepto}` : undefined,
        lt(turnos.inicio, fin),
        gt(sql`${turnos.inicio} + (${turnos.duracion} * interval '1 minute')`, t.inicio),
      ),
    )
    .limit(1);
  if (choque) return "El profesional ya tiene un turno en ese horario (en esta u otra sede). Elige otro hueco o márcalo como sobreturno.";
  return null;
}

/* ───────────── Calendario semanal ───────────── */

export type FiltroAgenda = { profesionalId?: number; servicioId?: number; salaId?: number };

/** Días consecutivos con sus citas, horarios y bloqueos: 7 para la semana, 42 para el mes. */
export async function getSemana(lunes: string, sedeId: number, filtro: FiltroAgenda = {}, cuantos = 7) {
  const { profesionalId, servicioId, salaId } = filtro;
  await connection();
  const dias = Array.from({ length: cuantos }, (_, i) => sumarDias(lunes, i));
  const desde = rangoDia(dias[0]).inicio;
  const hasta = rangoDia(dias[cuantos - 1]).fin;

  // Profesionales de la sede (para mostrar licencias y horarios sólo de ellos)
  const pros = profesionalId
    ? [profesionalId]
    : (await db.select({ id: profesionalSedes.profesionalId }).from(profesionalSedes).where(eq(profesionalSedes.sedeId, sedeId))).map((r) => r.id);

  const [lista, franjas, bloqs] = await Promise.all([
    db
      .select({
        id: turnos.id,
        inicio: turnos.inicio,
        duracion: turnos.duracion,
        estado: turnos.estado,
        sobreturno: turnos.sobreturno,
        pacienteId: turnos.pacienteId,
        paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`,
        profesional: profesionales.nombre,
        sala: schema.salas.nombre,
        servicio: schema.servicios.nombre,
        sinPago: sql<boolean>`${turnos.packVendidoId} is null and not exists(select 1 from ${schema.pagos} where ${schema.pagos.turnoId} = ${turnos.id} and ${schema.pagos.estado} <> 'anulado')`,
      })
      .from(turnos)
      .leftJoin(schema.salas, eq(turnos.salaId, schema.salas.id))
      .leftJoin(schema.servicios, eq(turnos.servicioId, schema.servicios.id))
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .where(
        and(
          eq(turnos.sedeId, sedeId),
          gte(turnos.inicio, desde),
          lt(turnos.inicio, hasta),
          turnoVigente,
          profesionalId ? eq(turnos.profesionalId, profesionalId) : undefined,
          servicioId ? eq(turnos.servicioId, servicioId) : undefined,
          salaId ? eq(turnos.salaId, salaId) : undefined,
        ),
      )
      .orderBy(asc(turnos.inicio)),
    pros.length
      ? db
          .select({ dia: horarios.diaSemana, desde: horarios.horaInicio, hasta: horarios.horaFin })
          .from(horarios)
          .where(and(eq(horarios.sedeId, sedeId), inArray(horarios.profesionalId, pros)))
      : Promise.resolve([]),
    db
      .select({ b: bloqueos, profesional: profesionales.nombre, sede: sedes.nombre })
      .from(bloqueos)
      .leftJoin(profesionales, eq(bloqueos.profesionalId, profesionales.id))
      .leftJoin(sedes, eq(bloqueos.sedeId, sedes.id))
      .where(
        and(
          lte(bloqueos.desde, dias[cuantos - 1]),
          gte(bloqueos.hasta, dias[0]),
          or(
            eq(bloqueos.tipo, "feriado"),
            and(eq(bloqueos.tipo, "cierre_sede"), eq(bloqueos.sedeId, sedeId)),
            pros.length ? and(eq(bloqueos.tipo, "licencia"), inArray(bloqueos.profesionalId, pros)) : undefined,
            salaId ? and(eq(bloqueos.tipo, "sala"), eq(bloqueos.salaId, salaId)) : undefined,
          ),
        ),
      ),
  ]);

  return {
    dias: dias.map((fecha) => {
      const dsem = diaSemana(fecha);
      return {
        fecha,
        turnos: lista.filter((t) => hoyISO(t.inicio) === fecha),
        franjas: franjas.filter((f) => f.dia === dsem),
        bloqueos: bloqs.filter(({ b }) => b.desde <= fecha && b.hasta >= fecha),
      };
    }),
  };
}

/* ───────────── Pantalla de disponibilidad ───────────── */

export async function getConfigDisponibilidad(sedeId: number) {
  await connection();
  const hoy = hoyISO();
  const [pros, franjas, bloqs] = await Promise.all([
    db
      .select({ id: profesionales.id, nombre: profesionales.nombre, duracion: profesionales.duracionTurno, maxSobreturnos: profesionales.maxSobreturnos })
      .from(profesionales)
      .innerJoin(profesionalSedes, and(eq(profesionalSedes.profesionalId, profesionales.id), eq(profesionalSedes.sedeId, sedeId)))
      .where(eq(profesionales.activo, true))
      .orderBy(asc(profesionales.nombre)),
    db
      .select({ h: horarios, sede: sedes.nombre })
      .from(horarios)
      .innerJoin(sedes, eq(horarios.sedeId, sedes.id))
      .orderBy(asc(horarios.diaSemana), asc(horarios.horaInicio)),
    db
      .select({ b: bloqueos, profesional: profesionales.nombre, sede: sedes.nombre, sala: schema.salas.nombre })
      .from(bloqueos)
      .leftJoin(profesionales, eq(bloqueos.profesionalId, profesionales.id))
      .leftJoin(sedes, eq(bloqueos.sedeId, sedes.id))
      .leftJoin(schema.salas, eq(bloqueos.salaId, schema.salas.id))
      .where(gte(bloqueos.hasta, hoy))
      .orderBy(asc(bloqueos.desde)),
  ]);
  return {
    profesionales: pros.map((p) => ({
      ...p,
      // Todos sus horarios (de todas las sedes): así se ve si un bloque nuevo choca con otra sede.
      horarios: franjas.filter(({ h }) => h.profesionalId === p.id),
    })),
    bloqueos: bloqs,
  };
}

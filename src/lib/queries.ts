import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, gte, ilike, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { APP_TIMEZONE, hoyISO, rangoDia, sumarDias } from "./fechas";

const { pacientes, profesionales, turnos, consultas, pagos, especialidades, sedes, profesionalSedes, usuarioSedes, organizacion, planes, aseguradoras } = schema;

/** "Sura EPS · Contributivo A", o null si es particular. */
const cobertura = sql<string | null>`${aseguradoras.nombre} || ' · ' || ${planes.nombre}`;

/** ¿El profesional atiende en esta sede? (para filtrar listas por sede) */
const atiendeEn = (sedeId: number) =>
  sql`exists(select 1 from ${profesionalSedes} where ${profesionalSedes.profesionalId} = ${profesionales.id} and ${profesionalSedes.sedeId} = ${sedeId})`;

const nombrePaciente = sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`;
/** Fecha local (YYYY-MM-DD) de un timestamp, en la zona de la clínica. */
const diaLocal = (col: typeof turnos.inicio | typeof pagos.fecha) =>
  sql<string>`to_char(${col} AT TIME ZONE ${sql.raw(`'${APP_TIMEZONE}'`)}, 'YYYY-MM-DD')`;
const horaLocal = sql<number>`extract(hour from ${turnos.inicio} AT TIME ZONE ${sql.raw(`'${APP_TIMEZONE}'`)})::int`;

/* ───────────── Panel ───────────── */

/** Indicadores del panel para UNA sede (los pacientes son de toda la organización). */
export async function getPanel(sedeId: number) {
  await connection();
  const hoy = hoyISO();
  const { inicio, fin } = rangoDia(hoy);
  const desde14 = rangoDia(sumarDias(hoy, -13)).inicio;
  const inicioMes = rangoDia(`${hoy.slice(0, 8)}01`).inicio;

  const [turnosHoy, [{ totalPacientes }], porDia, ingresos, asistencia, porHora, pros, proximo] = await Promise.all([
    db
      .select({
        id: turnos.id,
        inicio: turnos.inicio,
        estado: turnos.estado,
        motivo: turnos.motivo,
        pacienteId: pacientes.id,
        paciente: nombrePaciente,
        profesional: profesionales.nombre,
      })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, inicio), lt(turnos.inicio, fin)))
      .orderBy(asc(turnos.inicio)),
    db.select({ totalPacientes: sql<number>`count(*)::int` }).from(pacientes),
    db
      .select({ dia: diaLocal(turnos.inicio), n: sql<number>`count(*)::int` })
      .from(turnos)
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, desde14), lt(turnos.inicio, fin)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select({
        dia: diaLocal(pagos.fecha),
        cobrado: sql<number>`coalesce(sum(${pagos.monto}) filter (where ${pagos.estado} = 'pagado'), 0)::float`,
        pendiente: sql<number>`coalesce(sum(${pagos.monto}) filter (where ${pagos.estado} = 'pendiente'), 0)::float`,
      })
      .from(pagos)
      .where(and(eq(pagos.sedeId, sedeId), gte(pagos.fecha, inicioMes), lt(pagos.fecha, fin)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select({
        atendidos: sql<number>`count(*) filter (where ${turnos.estado} = 'atendido')::int`,
        ausentes: sql<number>`count(*) filter (where ${turnos.estado} = 'ausente')::int`,
      })
      .from(turnos)
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, rangoDia(sumarDias(hoy, -30)).inicio), lt(turnos.inicio, inicio))),
    db
      .select({ dia: diaLocal(turnos.inicio), hora: horaLocal, n: sql<number>`count(*)::int` })
      .from(turnos)
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, desde14), lt(turnos.inicio, fin)))
      .groupBy(sql`1`, sql`2`),
    db
      .select({
        id: profesionales.id,
        nombre: profesionales.nombre,
        especialidad: especialidades.nombre,
        hoy: sql<number>`(select count(*)::int from ${turnos} where ${turnos.profesionalId} = ${profesionales.id} and ${turnos.sedeId} = ${sedeId} and ${turnos.inicio} >= ${inicio.toISOString()} and ${turnos.inicio} < ${fin.toISOString()})`,
      })
      .from(profesionales)
      .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
      .where(and(eq(profesionales.activo, true), atiendeEn(sedeId)))
      .orderBy(asc(profesionales.nombre)),
    db
      .select({ inicio: turnos.inicio, paciente: nombrePaciente, profesional: profesionales.nombre, pacienteId: pacientes.id })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, new Date()), or(eq(turnos.estado, "pendiente"), eq(turnos.estado, "confirmado"))))
      .orderBy(asc(turnos.inicio))
      .limit(1),
  ]);

  // Serie de 14 días (rellena días sin turnos con 0)
  const serie14 = Array.from({ length: 14 }, (_, i) => {
    const d = sumarDias(hoy, i - 13);
    return porDia.find((r) => r.dia === d)?.n ?? 0;
  });

  // Ocupación por hora (8–17): rango min–max de turnos por día en los últimos 14 días
  const horas = Array.from({ length: 10 }, (_, i) => 8 + i);
  const dias = Array.from({ length: 14 }, (_, i) => sumarDias(hoy, i - 13));
  const ocupacion = horas.map((h) => {
    const valores = dias.map((d) => porHora.find((r) => r.dia === d && r.hora === h)?.n ?? 0);
    const hoyN = porHora.find((r) => r.dia === hoy && r.hora === h)?.n ?? 0;
    return { hora: h, min: Math.min(...valores), max: Math.max(...valores), hoy: hoyN };
  });

  const cobradoMes = ingresos.reduce((a, r) => a + r.cobrado, 0);
  const pendienteMes = ingresos.reduce((a, r) => a + r.pendiente, 0);
  const { atendidos, ausentes } = asistencia[0];

  return {
    hoy,
    turnosHoy,
    totalPacientes,
    serie14,
    ingresosSerie: ingresos.map((r) => r.cobrado),
    cobradoMes,
    pendienteMes,
    tasaAsistencia: atendidos + ausentes ? Math.round((atendidos / (atendidos + ausentes)) * 100) : 100,
    ocupacion,
    profesionales: pros,
    proximo: proximo[0] ?? null,
  };
}

/* ───────────── Pacientes ───────────── */

export async function listPacientes(q?: string) {
  await connection();
  const filtro = q
    ? or(
        ilike(pacientes.nombres, `%${q}%`),
        ilike(pacientes.apellidos, `%${q}%`),
        ilike(pacientes.documento, `%${q}%`),
        ilike(nombrePaciente, `%${q}%`),
      )
    : undefined;
  return db
    .select({
      id: pacientes.id,
      nombre: nombrePaciente,
      documento: pacientes.documento,
      tipoDocumento: pacientes.tipoDocumento,
      fechaNacimiento: pacientes.fechaNacimiento,
      telefono: pacientes.telefono,
      cobertura,
      ultimaVisita: sql<Date | null>`(select max(${consultas.fecha}) from ${consultas} where ${consultas.pacienteId} = ${pacientes.id})`,
    })
    .from(pacientes)
    .leftJoin(planes, eq(pacientes.planId, planes.id))
    .leftJoin(aseguradoras, eq(planes.aseguradoraId, aseguradoras.id))
    .where(filtro)
    .orderBy(asc(pacientes.apellidos), asc(pacientes.nombres))
    .limit(200);
}

export async function getPaciente(id: number) {
  await connection();
  const [fila] = await db
    .select({ p: pacientes, cobertura })
    .from(pacientes)
    .leftJoin(planes, eq(pacientes.planId, planes.id))
    .leftJoin(aseguradoras, eq(planes.aseguradoraId, aseguradoras.id))
    .where(eq(pacientes.id, id));
  if (!fila) return null;
  const p = fila.p;
  const [historia, citas, cobros] = await Promise.all([
    db
      .select({ c: consultas, profesional: profesionales.nombre, especialidad: especialidades.nombre })
      .from(consultas)
      .innerJoin(profesionales, eq(consultas.profesionalId, profesionales.id))
      .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
      .where(eq(consultas.pacienteId, id))
      .orderBy(desc(consultas.fecha)),
    db
      .select({ t: turnos, profesional: profesionales.nombre, sede: sedes.nombre })
      .from(turnos)
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
      .where(eq(turnos.pacienteId, id))
      .orderBy(desc(turnos.inicio))
      .limit(20),
    db.select().from(pagos).where(eq(pagos.pacienteId, id)).orderBy(desc(pagos.fecha)).limit(20),
  ]);
  return { paciente: p, cobertura: fila.cobertura, historia, turnos: citas, pagos: cobros };
}

/** Turnos de los últimos 14 días que llegaron (o están por atenderse) y todavía no tienen cobro. */
export async function getPorCobrar(sedeId: number) {
  await connection();
  const hoy = hoyISO();
  return db
    .select({
      id: turnos.id,
      inicio: turnos.inicio,
      estado: turnos.estado,
      servicioId: turnos.servicioId,
      pacienteId: pacientes.id,
      paciente: nombrePaciente,
      profesional: profesionales.nombre,
      especialidadId: profesionales.especialidadId,
    })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .where(
      and(
        eq(turnos.sedeId, sedeId),
        sql`${turnos.estado} in ('confirmado', 'en_sala', 'atendido')`,
        gte(turnos.inicio, rangoDia(sumarDias(hoy, -13)).inicio),
        lt(turnos.inicio, rangoDia(hoy).fin),
        sql`not exists(select 1 from ${pagos} where ${pagos.turnoId} = ${turnos.id} and ${pagos.estado} <> 'anulado')`,
        isNull(turnos.packVendidoId), // las sesiones de un paquete ya se pagaron al comprarlo
      ),
    )
    .orderBy(desc(turnos.inicio))
    .limit(30);
}

/* ───────────── Agenda ───────────── */

export async function getAgenda(fecha: string, sedeId: number, profesionalId?: number) {
  await connection();
  const { inicio, fin } = rangoDia(fecha);
  const conds = [eq(turnos.sedeId, sedeId), gte(turnos.inicio, inicio), lt(turnos.inicio, fin)];
  if (profesionalId) conds.push(eq(turnos.profesionalId, profesionalId));
  return db
    .select({
      id: turnos.id,
      inicio: turnos.inicio,
      duracion: turnos.duracion,
      estado: turnos.estado,
      motivo: turnos.motivo,
      sobreturno: turnos.sobreturno,
      origen: turnos.origen,
      packVendidoId: turnos.packVendidoId,
      pacienteId: pacientes.id,
      paciente: nombrePaciente,
      documento: pacientes.documento,
      telefono: pacientes.telefono,
      profesionalId: profesionales.id,
      profesional: profesionales.nombre,
      especialidad: especialidades.nombre,
      tieneConsulta: sql<boolean>`exists(select 1 from ${consultas} where ${consultas.turnoId} = ${turnos.id})`,
    })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
    .where(and(...conds))
    .orderBy(asc(turnos.inicio));
}

export async function getTurno(id: number) {
  await connection();
  const [t] = await db.select().from(turnos).where(eq(turnos.id, id));
  return t ?? null;
}

/* ───────────── Profesionales ───────────── */

/** Profesionales con su especialidad y sedes. `sedeId` limita a los que atienden en esa sede. */
export async function listProfesionales({ soloActivos = false, sedeId }: { soloActivos?: boolean; sedeId?: number } = {}) {
  await connection();
  const desde = rangoDia(sumarDias(hoyISO(), -30)).inicio;
  return db
    .select({
      p: profesionales,
      especialidad: especialidades.nombre,
      sedeIds: sql<number[]>`coalesce((select json_agg(${profesionalSedes.sedeId}) from ${profesionalSedes} where ${profesionalSedes.profesionalId} = ${profesionales.id}), '[]'::json)`,
      sedesNombres: sql<string | null>`(select string_agg(${sedes.nombre}, ' · ' order by ${sedes.nombre}) from ${profesionalSedes} join ${sedes} on ${sedes.id} = ${profesionalSedes.sedeId} where ${profesionalSedes.profesionalId} = ${profesionales.id})`,
      atendidos30: sql<number>`(select count(*)::int from ${turnos} where ${turnos.profesionalId} = ${profesionales.id} and ${turnos.estado} = 'atendido' and ${turnos.inicio} >= ${desde.toISOString()})`,
      proximos: sql<number>`(select count(*)::int from ${turnos} where ${turnos.profesionalId} = ${profesionales.id} and ${turnos.inicio} >= now() and ${turnos.estado} in ('pendiente','confirmado'))`,
    })
    .from(profesionales)
    .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
    .where(and(soloActivos ? eq(profesionales.activo, true) : undefined, sedeId ? atiendeEn(sedeId) : undefined))
    .orderBy(desc(profesionales.activo), asc(profesionales.nombre));
}

/* ───────────── Historias clínicas ───────────── */

/** `accesibles`: condición SQL sobre el paciente (sólo HC del médico tratante o con acceso de emergencia). */
export async function listConsultasRecientes(q: string | undefined, accesibles: SQL) {
  await connection();
  return db
    .select({
      id: consultas.id,
      fecha: consultas.fecha,
      motivo: consultas.motivo,
      diagnostico: consultas.diagnostico,
      cie10: consultas.codigoCie10,
      pacienteId: pacientes.id,
      paciente: nombrePaciente,
      profesional: profesionales.nombre,
    })
    .from(consultas)
    .innerJoin(pacientes, eq(consultas.pacienteId, pacientes.id))
    .innerJoin(profesionales, eq(consultas.profesionalId, profesionales.id))
    .where(
      and(
        accesibles,
        q ? or(ilike(consultas.diagnostico, `%${q}%`), ilike(consultas.codigoCie10, `%${q}%`), ilike(nombrePaciente, `%${q}%`)) : undefined,
      ),
    )
    .orderBy(desc(consultas.fecha))
    .limit(60);
}

/* ───────────── Usuarios ───────────── */

export async function listUsuarios() {
  await connection();
  return db
    .select({
      id: schema.usuarios.id,
      nombre: schema.usuarios.nombre,
      usuario: schema.usuarios.usuario,
      email: schema.usuarios.email,
      rol: schema.usuarios.rol,
      activo: schema.usuarios.activo,
      ultimoAcceso: schema.usuarios.ultimoAcceso,
      profesionalId: schema.usuarios.profesionalId,
      profesional: profesionales.nombre,
      sedeIds: sql<number[]>`coalesce((select json_agg(${usuarioSedes.sedeId}) from ${usuarioSedes} where ${usuarioSedes.usuarioId} = ${schema.usuarios.id}), '[]'::json)`,
      sedesNombres: sql<string | null>`(select string_agg(${sedes.nombre}, ' · ' order by ${sedes.nombre}) from ${usuarioSedes} join ${sedes} on ${sedes.id} = ${usuarioSedes.sedeId} where ${usuarioSedes.usuarioId} = ${schema.usuarios.id})`,
    })
    .from(schema.usuarios)
    .leftJoin(profesionales, eq(schema.usuarios.profesionalId, profesionales.id))
    .orderBy(desc(schema.usuarios.activo), asc(schema.usuarios.rol), asc(schema.usuarios.nombre));
}

/* ───────────── Caja ───────────── */

export async function getCaja(mes: string /* YYYY-MM */, sedeId: number) {
  await connection();
  const inicio = rangoDia(`${mes}-01`).inicio;
  const [y, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const fin = rangoDia(`${sig}-01`).inicio;
  const rango = and(eq(pagos.sedeId, sedeId), gte(pagos.fecha, inicio), lt(pagos.fecha, fin));

  const [movimientos, porMetodo] = await Promise.all([
    db
      .select({
        id: pagos.id,
        fecha: pagos.fecha,
        concepto: pagos.concepto,
        monto: pagos.monto,
        metodo: pagos.metodo,
        estado: pagos.estado,
        pacienteId: pacientes.id,
        paciente: nombrePaciente,
      })
      .from(pagos)
      .innerJoin(pacientes, eq(pagos.pacienteId, pacientes.id))
      .where(rango)
      .orderBy(desc(pagos.fecha)),
    db
      .select({ metodo: pagos.metodo, total: sql<number>`sum(${pagos.monto})::float`, n: sql<number>`count(*)::int` })
      .from(pagos)
      .where(and(rango, eq(pagos.estado, "pagado")))
      .groupBy(pagos.metodo),
  ]);

  const cobrado = movimientos.filter((p) => p.estado === "pagado").reduce((a, p) => a + Number(p.monto), 0);
  const pendiente = movimientos.filter((p) => p.estado === "pendiente").reduce((a, p) => a + Number(p.monto), 0);
  return { movimientos, porMetodo, cobrado, pendiente };
}

/* ───────────── Organización, sedes y especialidades ───────────── */

export async function getOrganizacion() {
  await connection();
  const [[org], listaSedes, listaEsp] = await Promise.all([
    db.select().from(organizacion).limit(1),
    db
      .select({
        s: sedes,
        profesionales: sql<number>`(select count(*)::int from ${profesionalSedes} where ${profesionalSedes.sedeId} = ${sedes.id})`,
        turnosProximos: sql<number>`(select count(*)::int from ${turnos} where ${turnos.sedeId} = ${sedes.id} and ${turnos.inicio} >= now() and ${turnos.estado} in ('pendiente','confirmado'))`,
      })
      .from(sedes)
      .orderBy(desc(sedes.activa), asc(sedes.nombre)),
    db
      .select({
        e: especialidades,
        profesionales: sql<number>`(select count(*)::int from ${profesionales} where ${profesionales.especialidadId} = ${especialidades.id})`,
      })
      .from(especialidades)
      .orderBy(desc(especialidades.activa), asc(especialidades.nombre)),
  ]);
  return { org: org ?? null, sedes: listaSedes, especialidades: listaEsp };
}

export async function listSedes() {
  await connection();
  return db.select({ id: sedes.id, nombre: sedes.nombre }).from(sedes).where(eq(sedes.activa, true)).orderBy(asc(sedes.nombre));
}

export async function listEspecialidades() {
  await connection();
  return db
    .select({ id: especialidades.id, nombre: especialidades.nombre })
    .from(especialidades)
    .where(eq(especialidades.activa, true))
    .orderBy(asc(especialidades.nombre));
}

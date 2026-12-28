import "server-only";
import { getMesesAnteriores } from "./anterior";
import { connection } from "next/server";
import { and, asc, desc, eq, gte, ilike, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { hoyISO, rangoDia, sumarDias } from "./fechas";

const { pacientes, profesionales, turnos, consultas, pagos, especialidades, sedes, profesionalSedes, usuarioSedes, organizacion, planes, aseguradoras } = schema;

/** "Sura EPS · Contributivo A", o null si es particular. */
const cobertura = sql<string | null>`${aseguradoras.nombre} || ' · ' || ${planes.nombre}`;

/** ¿El profesional atiende en esta sede? (para filtrar listas por sede) */
const atiendeEn = (sedeId: number) =>
  sql`exists(select 1 from ${profesionalSedes} where ${profesionalSedes.profesionalId} = ${profesionales.id} and ${profesionalSedes.sedeId} = ${sedeId})`;

const nombrePaciente = sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`;

/* ───────────── Panel ───────────── */

/**
 * Lo que necesita ver quien abre el sistema: los turnos de hoy y cuatro números. Nada de series históricas:
 * cada consulta de más es una espera de red más. `profesionalId` limita la agenda al médico que atiende.
 */
export async function getPanel(sedeId: number, opciones: { profesionalId?: number; conCaja?: boolean } = {}) {
  await connection();
  const hoy = hoyISO();
  const { inicio, fin } = rangoDia(hoy);
  const inicioMes = rangoDia(`${hoy.slice(0, 8)}01`).inicio;
  const { profesionalId, conCaja = false } = opciones;

  const [turnosHoy, [{ totalPacientes }], [asistencia], [ingresos], pros] = await Promise.all([
    db
      .select({
        id: turnos.id,
        inicio: turnos.inicio,
        duracion: turnos.duracion,
        estado: turnos.estado,
        motivo: turnos.motivo,
        sobreturno: turnos.sobreturno,
        profesionalId: turnos.profesionalId,
        pacienteId: pacientes.id,
        paciente: nombrePaciente,
        profesional: profesionales.nombre,
        tieneConsulta: sql<boolean>`exists(select 1 from ${consultas} where ${consultas.turnoId} = ${turnos.id})`,
      })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, inicio), lt(turnos.inicio, fin), profesionalId ? eq(turnos.profesionalId, profesionalId) : undefined))
      .orderBy(asc(turnos.inicio)),
    db.select({ totalPacientes: sql<number>`count(*)::int` }).from(pacientes),
    db
      .select({
        atendidos: sql<number>`count(*) filter (where ${turnos.estado} = 'atendido')::int`,
        ausentes: sql<number>`count(*) filter (where ${turnos.estado} = 'ausente')::int`,
      })
      .from(turnos)
      .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, rangoDia(sumarDias(hoy, -30)).inicio), lt(turnos.inicio, inicio))),
    conCaja
      ? db
          .select({
            cobrado: sql<number>`coalesce(sum(${pagos.monto}) filter (where ${pagos.estado} = 'pagado' and ${pagos.metodo} <> 'saldo'), 0)::float`,
            pendiente: sql<number>`coalesce(sum(${pagos.monto}) filter (where ${pagos.estado} = 'pendiente'), 0)::float`,
          })
          .from(pagos)
          .where(and(eq(pagos.sedeId, sedeId), gte(pagos.fecha, inicioMes), lt(pagos.fecha, fin)))
      : Promise.resolve([{ cobrado: 0, pendiente: 0 }]),
    profesionalId
      ? Promise.resolve([])
      : db
          .select({ id: profesionales.id, nombre: profesionales.nombre, especialidad: especialidades.nombre })
          .from(profesionales)
          .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
          .where(and(eq(profesionales.activo, true), atiendeEn(sedeId)))
          .orderBy(asc(profesionales.nombre)),
  ]);

  const { atendidos, ausentes } = asistencia;
  return {
    hoy,
    turnosHoy,
    totalPacientes,
    cobradoMes: ingresos.cobrado + (conCaja ? ((await getMesesAnteriores(sedeId, hoy.slice(0, 7), hoy.slice(0, 7)))[0]?.ingresos ?? 0) : 0), // incluye lo cargado del software anterior
    pendienteMes: ingresos.pendiente,
    tasaAsistencia: atendidos + ausentes ? Math.round((atendidos / (atendidos + ausentes)) * 100) : 100,
    profesionales: pros,
  };
}

/* ───────────── Pacientes ───────────── */

export const PACIENTES_POR_PAGINA = 50;

export async function listPacientes(q?: string, pagina = 1, archivados = false) {
  await connection();
  const filtro = q
    ? or(
        ilike(pacientes.nombres, `%${q}%`),
        ilike(pacientes.apellidos, `%${q}%`),
        ilike(pacientes.documento, `%${q}%`),
        ilike(nombrePaciente, `%${q}%`),
        ilike(sql`regexp_replace(coalesce(${pacientes.telefono}, ''), '\\D', '', 'g')`, `%${q}%`),
      )
    : undefined;
  // La búsqueda encuentra también a los archivados; la lista diaria no los muestra.
  const donde = and(filtro, archivados ? isNotNull(pacientes.archivadoEn) : q ? undefined : isNull(pacientes.archivadoEn));
  const [[{ total }], lista] = await Promise.all([db.select({ total: sql<number>`count(*)::int` }).from(pacientes).where(donde), consulta()]);
  return { total, lista };

  function consulta() { return db
    .select({
      id: pacientes.id,
      nombre: nombrePaciente,
      documento: pacientes.documento,
      tipoDocumento: pacientes.tipoDocumento,
      fechaNacimiento: pacientes.fechaNacimiento,
      telefono: pacientes.telefono,
      cobertura,
      archivadoEn: pacientes.archivadoEn,
      esPrueba: pacientes.esPrueba,
      // La última atención puede venir de la importación, sin consulta en este software.
      ultimaVisita: sql<Date | null>`coalesce((select max(${consultas.fecha}) from ${consultas} where ${consultas.pacienteId} = ${pacientes.id}), ${pacientes.ultimaAtencion}::timestamp at time zone 'America/Bogota')`,
    })
    .from(pacientes)
    .leftJoin(planes, eq(pacientes.planId, planes.id))
    .leftJoin(aseguradoras, eq(planes.aseguradoraId, aseguradoras.id))
    .where(donde)
    .orderBy(asc(pacientes.apellidos), asc(pacientes.nombres))
    .limit(PACIENTES_POR_PAGINA)
    .offset((pagina - 1) * PACIENTES_POR_PAGINA);
  }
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
  return { paciente: fila.p, cobertura: fila.cobertura };
}

/** Turnos recientes del paciente (la ficha los consulta en paralelo con la historia). */
export async function getTurnosPaciente(id: number) {
  await connection();
  return db
    .select({ t: turnos, profesional: profesionales.nombre, sede: sedes.nombre })
    .from(turnos)
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
    .where(eq(turnos.pacienteId, id))
    .orderBy(desc(turnos.inicio))
    .limit(8);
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

export async function getAgenda(fecha: string, sedeId: number, { profesionalId, servicioId, salaId }: { profesionalId?: number; servicioId?: number; salaId?: number } = {}) {
  await connection();
  const { inicio, fin } = rangoDia(fecha);
  const conds = [eq(turnos.sedeId, sedeId), gte(turnos.inicio, inicio), lt(turnos.inicio, fin)];
  if (profesionalId) conds.push(eq(turnos.profesionalId, profesionalId));
  if (servicioId) conds.push(eq(turnos.servicioId, servicioId));
  if (salaId) conds.push(eq(turnos.salaId, salaId));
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
      salaId: turnos.salaId,
      sala: schema.salas.nombre,
      servicio: schema.servicios.nombre,
      exigeConsentimiento: sql<boolean>`${schema.servicios.plantillaConsentimientoId} is not null`,
      consentimientoFirmado: sql<boolean>`exists(select 1 from consentimientos_firmados cf where cf.turno_id = ${turnos.id} and cf.decision = 'acepta')`,
      cuestionario: sql<string | null>`(select a.estado from anamnesis_previas a where a.turno_id = ${turnos.id})`,
      tieneConsulta: sql<boolean>`exists(select 1 from ${consultas} where ${consultas.turnoId} = ${turnos.id})`,
      sinPago: sql<boolean>`${turnos.estado} not in ('cancelado', 'reprogramado') and ${turnos.packVendidoId} is null and not exists(select 1 from ${pagos} where ${pagos.turnoId} = ${turnos.id} and ${pagos.estado} <> 'anulado')`,
    })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
    .leftJoin(schema.salas, eq(turnos.salaId, schema.salas.id))
    .leftJoin(schema.servicios, eq(turnos.servicioId, schema.servicios.id))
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
        q ? or(ilike(pacientes.documento, `${q}%`), ilike(consultas.diagnostico, `%${q}%`), ilike(consultas.codigoCie10, `%${q}%`), ilike(nombrePaciente, `%${q}%`)) : undefined,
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

  const [movimientos, porMetodo, [{ productos }], [antes]] = await Promise.all([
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
    db
      .select({ productos: sql<number>`coalesce(sum(${schema.ventasProductos.total}), 0)::float` })
      .from(schema.ventasProductos)
      .where(and(eq(schema.ventasProductos.sedeId, sedeId), eq(schema.ventasProductos.anulada, false), gte(schema.ventasProductos.fecha, inicio), lt(schema.ventasProductos.fecha, fin))),
    getMesesAnteriores(sedeId, mes, mes),
  ]);

  const anterior = antes?.ingresos ?? 0; // lo cargado del software anterior
  const cobrado = anterior + movimientos.filter((p) => p.estado === "pagado" && p.metodo !== "saldo").reduce((a, p) => a + Number(p.monto), 0) + productos;
  const pendiente = movimientos.filter((p) => p.estado === "pendiente").reduce((a, p) => a + Number(p.monto), 0);
  return { movimientos, porMetodo, cobrado, pendiente, productos, anterior };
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

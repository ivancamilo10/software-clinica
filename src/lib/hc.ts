import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { and, asc, desc, eq, gt, ne, notInArray, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { atiende, puede, type Rol } from "./permisos";

const { auditoria, accesosEmergencia, consultas, enmiendas, profesionales, especialidades, turnos, pacientes } = schema;

type Quien = { id: number; nombre: string; usuario?: string; rol: Rol; profesionalId: number | null };
type Accion = (typeof schema.accionAuditoria.enumValues)[number];

export const TIPOS_EMERGENCIA = ["Urgencia vital", "Continuidad de la atención", "Interconsulta", "Requerimiento legal o auditoría", "Solicitud del paciente"] as const;

/** Horas que dura un acceso de emergencia. */
export const HORAS_EMERGENCIA = 4;

export async function ipActual() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

export async function agenteActual() {
  return ((await headers()).get("user-agent") ?? "").slice(0, 300) || null;
}

/** Agrega una línea al registro de auditoría (que la base no deja modificar ni borrar). */
export async function auditar(
  quien: Quien | { nombre: string },
  accion: Accion,
  datos: { pacienteId?: number; consultaId?: number; detalle?: string; ip?: string; agente?: string } = {},
) {
  const u = "id" in quien ? quien : null;
  const { ip, agente, ...resto } = datos;
  await db.insert(auditoria).values({
    usuarioId: u?.id ?? null,
    usuario: (u ? `${u.nombre}${u.usuario ? ` (${u.usuario})` : ""}` : quien.nombre).slice(0, 120),
    rol: u?.rol ?? null,
    accion,
    ...resto,
    detalle: datos.detalle?.slice(0, 1000),
    ip: ip ?? (await ipActual()),
    agente: agente ?? (ip ? null : await agenteActual()),
  });
}

/**
 * ¿Puede este usuario ver la historia clínica de este paciente?
 * - Administrador clínico: administra y tiene ficha profesional activa.
 * - Médico tratante: tiene (o tuvo) un turno o una consulta con el paciente.
 * - Cualquiera con permiso "historia": acceso de emergencia vigente.
 * El resto del personal nunca la ve (recepción, contador).
 */
export async function accesoHC(u: Quien, pacienteId: number): Promise<{ ok: true; via: "administracion-clinica" | "tratante" } | { ok: true; via: "emergencia"; hasta: Date } | { ok: false; puedeSolicitar: boolean }> {
  if (!puede(u.rol, "historia")) return { ok: false, puedeSolicitar: false };
  if (u.rol === "admin" && atiende(u)) return { ok: true, via: "administracion-clinica" };
  // Las tres comprobaciones van en paralelo: una sola espera de red en lugar de dos seguidas.
  const profesionalId = u.profesionalId;
  const [turno, consulta, [acc], [prueba]] = await Promise.all([
    profesionalId
      ? db
          .select({ id: turnos.id })
          .from(turnos)
          .where(and(eq(turnos.pacienteId, pacienteId), eq(turnos.profesionalId, profesionalId), notInArray(turnos.estado, ["cancelado", "reprogramado"])))
          .limit(1)
      : [],
    profesionalId
      ? db
          .select({ id: consultas.id })
          .from(consultas)
          .where(and(eq(consultas.pacienteId, pacienteId), eq(consultas.profesionalId, profesionalId)))
          .limit(1)
      : [],
    db
      .select({ hasta: accesosEmergencia.hasta })
      .from(accesosEmergencia)
      .where(and(eq(accesosEmergencia.usuarioId, u.id), eq(accesosEmergencia.pacienteId, pacienteId), gt(accesosEmergencia.hasta, new Date())))
      .orderBy(desc(accesosEmergencia.hasta))
      .limit(1),
    db.select({ id: pacientes.id }).from(pacientes).where(and(eq(pacientes.id, pacienteId), eq(pacientes.esPrueba, true))),
  ]);
  // La de práctica no es de nadie: quien puede ver historias la abre.
  if (turno.length || consulta.length || prueba) return { ok: true, via: "tratante" };
  if (acc) return { ok: true, via: "emergencia", hasta: acc.hasta };
  return { ok: false, puedeSolicitar: true };
}

/** Condición SQL de acceso a historias: administración clínica, pacientes tratantes o acceso de emergencia. */
export function pacienteAccesible(u: Quien, pacienteIdCol: AnyColumn | SQL): SQL {
  if (u.rol === "admin" && atiende(u)) return sql`true`;
  const emergencia = sql`(exists(select 1 from ${pacientes} pp where pp.id = ${pacienteIdCol} and pp.es_prueba) or exists(select 1 from ${accesosEmergencia} ae where ae.usuario_id = ${u.id} and ae.paciente_id = ${pacienteIdCol} and ae.hasta > now()))`;
  if (!u.profesionalId) return emergencia;
  return sql`(exists(select 1 from ${turnos} t where t.paciente_id = ${pacienteIdCol} and t.profesional_id = ${u.profesionalId} and t.estado not in ('cancelado', 'reprogramado'))
    or exists(select 1 from ${consultas} c2 where c2.paciente_id = ${pacienteIdCol} and c2.profesional_id = ${u.profesionalId})
    or ${emergencia})`;
}

/** Registra CADA apertura de la historia, sin retrasar la página: se escribe cuando la respuesta ya salió (after). */
export async function auditarLecturaDiferida(u: Quien, pacienteId: number, via: string, que = "Historia clínica") {
  // IP y navegador se leen antes: dentro de after() ya no se puede leer la petición.
  const motivo = via === "emergencia" ? "acceso de emergencia" : via === "administracion-clinica" ? "administración clínica" : "profesional tratante";
  const [ip, agente] = await Promise.all([ipActual(), agenteActual()]);
  after(() =>
    auditar(u, "ver_hc", { pacienteId, ip, agente: agente ?? "", detalle: `${que} · ${motivo}` }).catch((e) => console.error("No se pudo auditar la lectura de la HC", e)),
  );
}


/** Historia clínica del paciente: consultas con su verificación de integridad y sus enmiendas. */
export async function getHistoria(pacienteId: number) {
  // Consultas y enmiendas se piden a la vez (la base une por paciente, no por una lista de ids).
  const [filas, enms] = await Promise.all([getConsultasConIntegridad(pacienteId), getEnmiendasDePaciente(pacienteId)]);
  // Folio: número consecutivo dentro de la historia del paciente (Res. 1995 de 1999, art. 5 y 6). La lista viene de la más nueva a la más vieja.
  return filas.map((f, i) => ({ ...f, folio: filas.length - i, enmiendas: enms.filter((x) => x.e.consultaId === f.c.id) }));
}

function getEnmiendasDePaciente(pacienteId: number) {
  return db
    .select({ e: enmiendas, profesional: profesionales.nombre, integra: sql<boolean>`${enmiendas.huella} = huella_enmienda(${enmiendas})` })
    .from(enmiendas)
    .innerJoin(consultas, eq(enmiendas.consultaId, consultas.id))
    .innerJoin(profesionales, eq(enmiendas.profesionalId, profesionales.id))
    .where(eq(consultas.pacienteId, pacienteId))
    .orderBy(asc(enmiendas.fecha));
}

function getConsultasConIntegridad(pacienteId: number) {
  return db
    .select({
      c: consultas,
      profesional: profesionales.nombre,
      registro: profesionales.registro,
      especialidad: especialidades.nombre,
      // La base recalcula la huella: si no coincide con la guardada, alguien alteró la consulta.
      integra: sql<boolean>`${consultas.huella} = huella_consulta(${consultas})`,
    })
    .from(consultas)
    .innerJoin(profesionales, eq(consultas.profesionalId, profesionales.id))
    .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
    .where(eq(consultas.pacienteId, pacienteId))
    .orderBy(desc(consultas.fecha));
}

/* ───────────── Pantalla de auditoría ───────────── */

export const AUDITORIA_POR_PAGINA = 100;

export async function getAuditoria(filtro: { accion?: Accion; usuarioId?: number; pacienteId?: number; pagina?: number }) {
  const conds = [
    filtro.accion ? eq(auditoria.accion, filtro.accion) : undefined,
    filtro.usuarioId ? eq(auditoria.usuarioId, filtro.usuarioId) : undefined,
    filtro.pacienteId ? eq(auditoria.pacienteId, filtro.pacienteId) : undefined,
  ];
  const [eventos, emergencias, [integridad], usuarios] = await Promise.all([
    db
      .select({ a: auditoria, paciente: sql<string | null>`(select nombres || ' ' || apellidos from pacientes where id = ${auditoria.pacienteId})` })
      .from(auditoria)
      .where(and(...conds))
      .orderBy(desc(auditoria.id))
      .limit(AUDITORIA_POR_PAGINA)
      .offset(((filtro.pagina ?? 1) - 1) * AUDITORIA_POR_PAGINA),
    db
      .select({
        a: accesosEmergencia,
        usuario: schema.usuarios.nombre,
        rol: schema.usuarios.rol,
        paciente: sql<string>`${schema.pacientes.nombres} || ' ' || ${schema.pacientes.apellidos}`,
      })
      .from(accesosEmergencia)
      .innerJoin(schema.usuarios, eq(accesosEmergencia.usuarioId, schema.usuarios.id))
      .innerJoin(schema.pacientes, eq(accesosEmergencia.pacienteId, schema.pacientes.id))
      .orderBy(desc(accesosEmergencia.desde))
      .limit(30),
    db
      .select({
        total: sql<number>`count(*)::int`,
        alteradas: sql<number>`count(*) filter (where ${consultas.huella} is distinct from huella_consulta(${consultas}))::int`,
      })
      .from(consultas),
    db.select({ id: schema.usuarios.id, nombre: schema.usuarios.nombre }).from(schema.usuarios).where(ne(schema.usuarios.activo, false)).orderBy(asc(schema.usuarios.nombre)),
  ]);
  return { eventos, emergencias, integridad, usuarios };
}

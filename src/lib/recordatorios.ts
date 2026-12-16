import "server-only";
import { headers } from "next/headers";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtDiaISO, fmtHora, hoyISO } from "./fechas";
import { filas } from "./facturacion";

const { especialidades, organizacion, pacientes, profesionales, recordatorios, sedes, turnos } = schema;

/* ───────────── Consentimiento (Ley 1581 de 2012) ───────────── */

/** Si cambias el texto, sube la versión: cada aceptación guarda la versión que el paciente leyó. */
export const VERSION_CONSENTIMIENTO = "2026-12";

/* ───────────── Mensajes ───────────── */

/**
 * URL pública del sistema para los enlaces de los mensajes.
 * En producción NUNCA se arma con la cabecera Host del pedido (se podría falsificar y mandar
 * a los pacientes a otro sitio): APP_URL, o el dominio de producción que informa Vercel.
 */
export async function urlBase() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.URL && process.env.NETLIFY) return process.env.URL.replace(/\/$/, ""); // dominio principal en Netlify
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.NODE_ENV === "production") throw new Error("Falta APP_URL (URL pública del sistema).");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  } catch {
    return "http://localhost:3000";
  }
}

/** Celular colombiano a formato internacional sin "+": "304 121 4639" → "573041214639". */
export function normalizarCelular(tel: string | null) {
  const d = (tel ?? "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("3")) return `57${d}`;
  if (d.length === 12 && d.startsWith("573")) return d;
  return null;
}

type Datos = { nombre: string; inicio: Date; profesional: string; especialidad: string; sede: string; direccion: string | null; org: string; codigo: string | null };

export function textoMensaje(tipo: string, d: Datos, base: string) {
  const cuando = `${fmtDiaISO(hoyISO(d.inicio))} a las ${fmtHora(d.inicio)}`;
  const donde = `${d.sede}${d.direccion ? ` (${d.direccion})` : ""}`;
  const link = d.codigo ? `\nConfirmar o cancelar: ${base}/reservar/turno/${d.codigo}` : "";
  if (tipo === "confirmacion") {
    return `Hola ${d.nombre}, tu cita en ${d.org} quedó agendada para el ${cuando} con ${d.profesional} (${d.especialidad}), en ${donde}.${link}`;
  }
  return `Hola ${d.nombre}, te recordamos tu cita de mañana, ${cuando}, con ${d.profesional} en ${donde}. Llega 15 minutos antes con tu documento. Si no puedes asistir, cancélala para que otro paciente use el espacio.${link}`;
}

/* ───────────── Proveedor de envío ───────────── */

/**
 * Aquí se conecta el servicio real de correo (p. ej. un proveedor transaccional) y de WhatsApp
 * (WhatsApp Business Platform, con plantillas aprobadas por Meta). Mientras RECORDATORIOS_MODO
 * no sea "real", los mensajes se SIMULAN: se guardan como enviados y se ven en /recordatorios.
 */
export const modoSimulacion = () => process.env.RECORDATORIOS_MODO !== "real";

async function enviar(canal: "email" | "whatsapp", destino: string, texto: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (modoSimulacion()) {
    // Sin datos del paciente en el log: el texto queda guardado en la tabla, con control de acceso.
    console.log(`[recordatorio simulado] ${canal}`);
    return { ok: true };
  }
  void destino;
  void texto;
  return { ok: false, error: `No hay proveedor de ${canal} configurado. Ver docs/CAPACITACION.md (Paso 9).` };
}

/* ───────────── Cola ───────────── */

/** Programa la confirmación (ya) y el recordatorio 24 h antes, si el paciente aceptó recibirlos. */
/** `conConfirmacion: false` para series (packs): sólo el recordatorio del día antes de cada sesión. */
export async function programarRecordatorios(turnoId: number, { conConfirmacion = true } = {}) {
  const [t] = await db
    .select({ inicio: turnos.inicio, canal: pacientes.canalRecordatorio, email: pacientes.email, telefono: pacientes.telefono })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .where(eq(turnos.id, turnoId));
  if (!t?.canal) return 0;
  const destino = t.canal === "email" ? t.email : normalizarCelular(t.telefono);
  if (!destino) return 0;
  const ahora = new Date();
  const dia = new Date(t.inicio.getTime() - 24 * 3_600_000);
  const filasNuevas = [
    ...(conConfirmacion ? [{ turnoId, tipo: "confirmacion", canal: t.canal, destino, programadoPara: ahora }] : []),
    ...(dia.getTime() > ahora.getTime() + 3_600_000 ? [{ turnoId, tipo: "recordatorio_24h", canal: t.canal, destino, programadoPara: dia }] : []),
  ];
  await db.insert(recordatorios).values(filasNuevas).onConflictDoNothing();
  return filasNuevas.length;
}

export async function cancelarRecordatorios(turnoId: number) {
  await db.update(recordatorios).set({ estado: "cancelado" }).where(and(eq(recordatorios.turnoId, turnoId), eq(recordatorios.estado, "pendiente")));
}

/**
 * Envía lo que ya tocaba. Cada ejecución "reserva" sus filas (FOR UPDATE SKIP LOCKED) para que
 * dos ejecuciones simultáneas no manden el mismo mensaje dos veces. Tras 3 intentos queda fallido.
 */
export async function procesarPendientes(opts: { turnoId?: number; limite?: number } = {}) {
  const tomadas = filas<{ id: number; tipo: string; canal: "email" | "whatsapp"; destino: string; turno_id: number; intentos: number }>(
    await db.execute(sql`
      update recordatorios set intentos = intentos + 1
      where id in (
        select r.id from recordatorios r join turnos t on t.id = r.turno_id
        where r.estado = 'pendiente' and r.programado_para <= now() and t.estado not in ('cancelado', 'atendido', 'ausente')
          ${opts.turnoId ? sql`and r.turno_id = ${opts.turnoId}` : sql``}
        order by r.programado_para limit ${opts.limite ?? 50}
        for update of r skip locked
      )
      returning id, tipo, canal, destino, turno_id, intentos`),
  );
  // Los de turnos ya cancelados o pasados no se mandan.
  await db.execute(sql`
    update recordatorios r set estado = 'cancelado' from turnos t
    where t.id = r.turno_id and r.estado = 'pendiente' and (t.estado = 'cancelado' or t.inicio < now())`);
  if (!tomadas.length) return { enviados: 0, fallidos: 0 };

  const [org] = await db.select({ nombre: organizacion.nombre }).from(organizacion).limit(1);
  const base = await urlBase();
  let enviados = 0;
  let fallidos = 0;
  for (const r of tomadas) {
    const [d] = await db
      .select({
        nombre: pacientes.nombres,
        inicio: turnos.inicio,
        profesional: profesionales.nombre,
        especialidad: especialidades.nombre,
        sede: sedes.nombre,
        direccion: sedes.direccion,
        codigo: turnos.codigo,
      })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
      .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
      .where(eq(turnos.id, r.turno_id));
    if (!d) continue;
    const texto = textoMensaje(r.tipo, { ...d, nombre: d.nombre.split(" ")[0], org: org?.nombre ?? "la clínica" }, base);
    const res = await enviar(r.canal, r.destino, texto);
    if (res.ok) {
      enviados++;
      await db.update(recordatorios).set({ estado: "enviado", enviadoEn: new Date(), mensaje: texto, error: null }).where(eq(recordatorios.id, r.id));
    } else {
      fallidos++;
      await db
        .update(recordatorios)
        .set({ estado: r.intentos >= 3 ? "fallido" : "pendiente", mensaje: texto, error: res.error })
        .where(eq(recordatorios.id, r.id));
    }
  }
  return { enviados, fallidos };
}

export async function getPanelRecordatorios() {
  const [lista, [resumen]] = await Promise.all([
    db
      .select({
        r: recordatorios,
        paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`,
        pacienteId: pacientes.id,
        inicio: turnos.inicio,
        origen: turnos.origen,
      })
      .from(recordatorios)
      .innerJoin(turnos, eq(recordatorios.turnoId, turnos.id))
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .orderBy(desc(recordatorios.programadoPara))
      .limit(80),
    db
      .select({
        pendientes: sql<number>`count(*) filter (where ${recordatorios.estado} = 'pendiente')::int`,
        vencidos: sql<number>`count(*) filter (where ${recordatorios.estado} = 'pendiente' and ${recordatorios.programadoPara} <= now())::int`,
        enviados: sql<number>`count(*) filter (where ${recordatorios.estado} = 'enviado')::int`,
        fallidos: sql<number>`count(*) filter (where ${recordatorios.estado} = 'fallido')::int`,
      })
      .from(recordatorios),
  ]);
  return { lista, resumen };
}

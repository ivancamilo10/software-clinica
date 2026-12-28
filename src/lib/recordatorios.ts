import "server-only";
import { enviarCorreo } from "./correo";
import { headers } from "next/headers";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtDiaISO, fmtHora, hoyISO } from "./fechas";
import { filas } from "./facturacion";
import { normalizarCelular } from "./telefono";
import { ErrorServicio, modo } from "./modos";
import { pausaEntreEnvios, whatsappListo } from "./puente";
import { leerConfig } from "./configuracion";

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

export { normalizarCelular } from "./telefono";

type Datos = { nombre: string; inicio: Date; profesional: string; especialidad: string; sede: string; direccion: string | null; org: string };

export const PIDE_CONFIRMAR = "📲 Para confirmar tu asistencia, responde *confirmo*. Si no puedes asistir, responde *cancelar*.";

/** Se confirma o cancela respondiendo el chat: el asistente entiende «confirmo» y «cancelar». */
export function textoMensaje(tipo: string, d: Datos, canal: "email" | "whatsapp") {
  const cuando = `${fmtDiaISO(hoyISO(d.inicio))} a las ${fmtHora(d.inicio)}`;
  const donde = `${d.sede}${d.direccion ? ` (${d.direccion})` : ""}`;
  const link = canal === "whatsapp" ? `\n${PIDE_CONFIRMAR}` : "\nPara confirmar o cancelar, escríbenos por WhatsApp.";
  if (canal === "whatsapp") {
    if (tipo === "confirmacion") {
      return `Hola ${d.nombre} 👋\n\n✅ *Tu cita quedó agendada*\n📅 *Fecha y hora:* ${cuando}\n👩‍⚕️ *Profesional:* ${d.profesional} (${d.especialidad})\n📍 *Lugar:* ${donde}${link}`;
    }
    return `Hola ${d.nombre} 👋\n\n⏰ *Te recordamos tu próxima cita*\n📅 *Fecha y hora:* ${cuando}\n👩‍⚕️ *Profesional:* ${d.profesional}\n📍 *Lugar:* ${donde}\n\nPor favor, llega 15 minutos antes con tu documento. Si no puedes asistir, cancélala para que otra persona pueda aprovechar el espacio.${link}`;
  }
  if (tipo === "confirmacion") {
    return `Hola ${d.nombre}, tu cita en ${d.org} quedó agendada para el ${cuando} con ${d.profesional} (${d.especialidad}), en ${donde}.${link}`;
  }
  return `Hola ${d.nombre}, te recordamos tu cita del ${cuando}, con ${d.profesional} en ${donde}. Llega 15 minutos antes con tu documento. Si no puedes asistir, cancélala para que otro paciente use el espacio.${link}`;
}

/* ───────────── Proveedor de envío ───────────── */

/** WhatsApp usa el mismo adaptador del chat; el correo, Resend. Sin configurar devuelve el motivo: no se finge el envío. */
async function enviar(canal: "email" | "whatsapp", destino: string, texto: string, pacienteId: number): Promise<{ simulado: boolean }> {
  if (canal === "whatsapp") {
    const { enviarAPaciente } = await import("./whatsapp");
    await enviarAPaciente({ telefono: destino, pacienteId, texto, modulo: "recordatorios" });
    return { simulado: modo("whatsapp") === "sandbox" };
  }
  return enviarCorreo({ para: [destino], asunto: "Tu cita", texto });
}

/* ───────────── Cola ───────────── */

/** Programa la confirmación (ya) y el recordatorio 24 h antes, si el paciente aceptó recibirlos. */
/** `conConfirmacion: false` para series (packs): sólo el recordatorio del día antes de cada sesión. */
export async function programarRecordatorios(turnoId: number, { conConfirmacion = true } = {}) {
  const [t] = await db
    .select({ inicio: turnos.inicio, canal: pacientes.canalRecordatorio, email: pacientes.email, telefono: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})` })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .where(eq(turnos.id, turnoId));
  if (!t?.canal) return 0;
  const destino = t.canal === "email" ? t.email : normalizarCelular(t.telefono);
  if (!destino) return 0;
  const ahora = new Date();
  const { horasAntes } = await leerConfig("recordatorios");
  const filasNuevas = [
    ...(conConfirmacion ? [{ turnoId, tipo: "confirmacion", canal: t.canal, destino, programadoPara: ahora }] : []),
    ...horasAntes
      .map((h) => ({ turnoId, tipo: `recordatorio_${h}h`, canal: t.canal!, destino, programadoPara: new Date(t.inicio.getTime() - h * 3_600_000) }))
      .filter((x) => x.programadoPara.getTime() > ahora.getTime() + 1_800_000),
  ];
  if (!filasNuevas.length) return 0;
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
  const conWhatsapp = !!opts.turnoId || (await whatsappListo());
  let primero = true;
  const tomadas = filas<{ id: number; tipo: string; canal: "email" | "whatsapp"; destino: string; turno_id: number; intentos: number }>(
    await db.execute(sql`
      update recordatorios set intentos = intentos + 1
      where id in (
        select r.id from recordatorios r join turnos t on t.id = r.turno_id
        where r.estado = 'pendiente' and r.programado_para <= now() and t.estado not in ('cancelado', 'reprogramado', 'atendido', 'ausente')
          ${conWhatsapp ? sql`` : sql`and r.canal <> 'whatsapp'`}
          ${opts.turnoId ? sql`and r.turno_id = ${opts.turnoId}` : sql``}
        order by r.programado_para limit ${opts.limite ?? 50}
        for update of r skip locked
      )
      returning id, tipo, canal, destino, turno_id, intentos`),
  );
  // Los de turnos ya cancelados o pasados no se mandan.
  await db.execute(sql`
    update recordatorios r set estado = 'cancelado' from turnos t
    where t.id = r.turno_id and r.estado = 'pendiente' and (t.estado in ('cancelado', 'reprogramado') or t.inicio < now())`);
  if (!tomadas.length) return { enviados: 0, fallidos: 0 };

  const [org] = await db.select({ nombre: organizacion.nombre }).from(organizacion).limit(1);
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
        pacienteId: turnos.pacienteId,
      })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
      .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
      .where(eq(turnos.id, r.turno_id));
    if (!d) continue;
    const texto = textoMensaje(r.tipo, { ...d, nombre: d.nombre.split(" ")[0], org: org?.nombre ?? "la clínica" }, r.canal);
    if (r.canal === "whatsapp") {
      if (!primero) await pausaEntreEnvios();
      primero = false;
    }
    try {
      const { simulado } = await enviar(r.canal, r.destino, texto, d.pacienteId);
      enviados++;
      await db.update(recordatorios).set({ estado: "enviado", enviadoEn: new Date(), mensaje: texto, error: null, simulado }).where(eq(recordatorios.id, r.id));
    } catch (e) {
      fallidos++;
      const definitivo = r.intentos >= 3 || (e instanceof ErrorServicio && !e.reintentable);
      if (!(e instanceof ErrorServicio)) console.error("Recordatorio:", e);
      await db
        .update(recordatorios)
        .set({ estado: definitivo ? "fallido" : "pendiente", mensaje: texto, error: e instanceof ErrorServicio ? e.message : "Error inesperado al enviar." })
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

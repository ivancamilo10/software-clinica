import "server-only";
import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guardarDocumento } from "./almacen";
import { encolarYEnviar } from "./cola";
import { leerConfig } from "./configuracion";
import { fmtFecha, fmtFechaHora } from "./fechas";
import { Documento } from "./pdf";
import { urlBase } from "./recordatorios";
import { normalizarCelular } from "./telefono";
import { modo } from "./modos";

const { solicitudesConsentimiento: sol, pacientes, turnos, servicios, profesionales, plantillasConsentimiento: plantillas, consentimientosFirmados: firmados, consentimientoRevocatorias, organizacion, documentos } = schema;

const DIAS_VIGENCIA = 15;

type Datos = { pacienteId: number; plantillaId: number; turnoId?: number | null; servicioId?: number | null; profesionalId?: number | null; procedimiento?: string | null; creadoPor?: number | null };

/** Crea el enlace seguro (o reutiliza el que sigue vigente para la misma cita y plantilla). */
export async function crearSolicitud(d: Datos) {
  const [vigente] = await db
    .select()
    .from(sol)
    .where(and(eq(sol.pacienteId, d.pacienteId), eq(sol.plantillaId, d.plantillaId), eq(sol.estado, "pendiente"), gt(sol.venceEn, new Date()), d.turnoId ? eq(sol.turnoId, d.turnoId) : isNull(sol.turnoId), d.procedimiento ? eq(sol.procedimiento, d.procedimiento) : undefined))
    .limit(1);
  if (vigente) return vigente;
  const [nueva] = await db
    .insert(sol)
    .values({ ...d, token: randomBytes(32).toString("hex"), venceEn: new Date(Date.now() + DIAS_VIGENCIA * 86_400_000) })
    .returning();
  return nueva;
}

export const enlaceFirma = async (token: string) => `${await urlBase()}/firmar/${token}`;

/** Envía el enlace por WhatsApp. `reenvio` permite mandarlo otra vez a propósito. */
export async function enviarSolicitud(id: number, reenvio = false) {
  const [s] = await db
    .select({ s: sol, nombres: pacientes.nombres, telefono: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})`, titulo: plantillas.nombre })
    .from(sol)
    .innerJoin(pacientes, eq(sol.pacienteId, pacientes.id))
    .innerJoin(plantillas, eq(sol.plantillaId, plantillas.id))
    .where(eq(sol.id, id));
  if (!s || s.s.estado !== "pendiente") return { error: "Esa solicitud ya no está pendiente." };
  const telefono = normalizarCelular(s.telefono);
  if (!telefono) return { error: "El paciente no tiene un celular colombiano válido para WhatsApp." };
  const r = await encolarYEnviar(`consentimiento-${id}${reenvio ? `-${Date.now()}` : ""}`, {
    tipo: "wa_texto",
    telefono,
    pacienteId: s.s.pacienteId,
    modulo: "consentimientos",
    texto: `Hola ${s.nombres.split(" ")[0]}, antes de tu cita necesitamos que leas y firmes: «${s.titulo}»${s.s.procedimiento ? ` (${s.s.procedimiento})` : ""}. Hazlo desde tu celular: ${await enlaceFirma(s.s.token)} El enlace es personal y vence el ${fmtFecha(s.s.venceEn)}.`,
  });
  if (!r.error) await db.update(sol).set({ enviadoEn: new Date() }).where(eq(sol.id, id));
  return { error: r.error };
}

/** Si el servicio de la cita exige consentimiento, lo prepara y (si así está configurado) lo envía. */
export async function solicitarAlAgendar(turnoId: number) {
  const [t] = await db.select({ t: turnos, s: servicios }).from(turnos).innerJoin(servicios, eq(turnos.servicioId, servicios.id)).where(eq(turnos.id, turnoId));
  if (!t?.s.plantillaConsentimientoId) return;
  const s = await crearSolicitud({ pacienteId: t.t.pacienteId, plantillaId: t.s.plantillaConsentimientoId, turnoId, servicioId: t.s.id, profesionalId: t.t.profesionalId, procedimiento: t.s.nombre });
  if ((await leerConfig("recordatorios")).consentimientoAlAgendar && modo("whatsapp") !== "sin_configurar") await enviarSolicitud(s.id);
}

export async function getSolicitudPorToken(token: string) {
  await connection();
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const [s] = await db
    .select({ s: sol, p: pacientes, plantilla: plantillas, profesional: profesionales.nombre, inicio: turnos.inicio })
    .from(sol)
    .innerJoin(pacientes, eq(sol.pacienteId, pacientes.id))
    .innerJoin(plantillas, eq(sol.plantillaId, plantillas.id))
    .leftJoin(profesionales, eq(sol.profesionalId, profesionales.id))
    .leftJoin(turnos, eq(sol.turnoId, turnos.id))
    .where(eq(sol.token, token));
  return s ?? null;
}

export async function solicitudesPendientes(pacienteId?: number) {
  await connection();
  return db
    .select({ s: sol, titulo: plantillas.nombre, paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, inicio: turnos.inicio })
    .from(sol)
    .innerJoin(plantillas, eq(sol.plantillaId, plantillas.id))
    .innerJoin(pacientes, eq(sol.pacienteId, pacientes.id))
    .leftJoin(turnos, eq(sol.turnoId, turnos.id))
    .where(and(eq(sol.estado, "pendiente"), pacienteId ? eq(sol.pacienteId, pacienteId) : undefined))
    .orderBy(desc(sol.id))
    .limit(50);
}

/** PDF inalterable del consentimiento firmado. Se genera una vez, al firmar; si faltara, se genera al pedirlo. */
export async function pdfConsentimiento(id: number, creadoPor: number | null) {
  const [ya] = await db.select({ id: documentos.id }).from(documentos).where(and(eq(documentos.tipo, "consentimiento"), eq(documentos.referenciaId, id))).limit(1);
  if (ya) return ya.id;
  const [f] = await db
    .select({ c: firmados, p: pacientes, profesional: profesionales, inicio: turnos.inicio, servicio: servicios.nombre, revocado: consentimientoRevocatorias.fecha })
    .from(firmados)
    .innerJoin(pacientes, eq(firmados.pacienteId, pacientes.id))
    .leftJoin(profesionales, eq(firmados.profesionalId, profesionales.id))
    .leftJoin(turnos, eq(firmados.turnoId, turnos.id))
    .leftJoin(servicios, eq(firmados.servicioId, servicios.id))
    .leftJoin(consentimientoRevocatorias, eq(consentimientoRevocatorias.consentimientoId, firmados.id))
    .where(eq(firmados.id, id));
  if (!f) return null;
  const [org] = await db.select().from(organizacion).limit(1);
  const { c, p } = f;
  const d = await Documento.crear({
    titulo: c.titulo,
    subtitulo: `Versión ${c.version} · ${fmtFechaHora(c.fecha)}`,
    encabezado: [org?.nombre, org?.nit && `NIT ${org.nit}`, org?.direccion, org?.telefono],
  });
  d.dato("Paciente", `${p.nombres} ${p.apellidos} · ${p.tipoDocumento} ${p.documento} · historia n.º ${p.id}`)
    .dato("Procedimiento", c.procedimiento ?? f.servicio)
    .dato("Cita", f.inicio ? fmtFechaHora(f.inicio) : null)
    .dato("Profesional", f.profesional && `${f.profesional.nombre}${f.profesional.registro ? ` · registro ${f.profesional.registro}` : ""}`);
  d.escribir(c.decision === "acepta" ? "Decisión: ACEPTA" : "Decisión: NO ACEPTA (disentimiento)", { tam: 11, fuerte: true });
  d.separador().escribir(c.texto).separador();
  await d.imagen(c.firma, 80);
  d.escribir(`${c.firmanteNombre} · documento ${c.firmanteDocumento}`, { fuerte: true });
  d.nota(c.firmanteRelacion === "paciente" ? "Firma el paciente" : `Firma como representante (${c.parentesco})`);
  d.seccion("Trazabilidad").nota(
    [`Firmado ${c.medio === "enlace" ? "por enlace personal desde el dispositivo del firmante" : "en pantalla, en la consulta"} el ${fmtFechaHora(c.fecha)}.`, c.ip && `IP: ${c.ip}`, c.agente && `Navegador: ${c.agente}`, `Huella SHA-256 del contenido: ${c.huella}`].filter(Boolean).join("\n"),
  );
  const datos = await d.terminar(`Consentimiento n.º ${c.id} · Huella ${c.huella.slice(0, 24)}`);
  return guardarDocumento({ tipo: "consentimiento", pacienteId: c.pacienteId, referenciaId: c.id, nombre: `consentimiento-${c.id}.pdf`, mime: "application/pdf", datos, creadoPor });
}

export async function reenviarConsentimiento(id: number, usuarioId: number) {
  const [f] = await db
    .select({ titulo: firmados.titulo, pacienteId: firmados.pacienteId, telefono: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})` })
    .from(firmados)
    .innerJoin(pacientes, eq(firmados.pacienteId, pacientes.id))
    .where(eq(firmados.id, id));
  const telefono = normalizarCelular(f?.telefono);
  if (!f || !telefono) return { error: "El paciente no tiene un celular colombiano válido para WhatsApp." };
  const documentoId = await pdfConsentimiento(id, usuarioId);
  if (!documentoId) return { error: "No se encontró el consentimiento." };
  const r = await encolarYEnviar(`cons-pdf-${id}-${Date.now()}`, { tipo: "wa_documento", telefono, pacienteId: f.pacienteId, documentoId, modulo: "consentimientos", texto: `Te enviamos copia de tu documento firmado: «${f.titulo}».` });
  return { error: r.error };
}

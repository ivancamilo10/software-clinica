"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { fmtFecha } from "./fechas";
import { agenteActual, auditar, ipActual } from "./hc";
import { crearSolicitud, enviarSolicitud, getSolicitudPorToken, pdfConsentimiento, reenviarConsentimiento } from "./solicitudes";
import { getNombreClinica, getPlantilla, huellaConsentimiento } from "./consentimientos";
import { renderizarTexto } from "./consentimiento-texto";
import { puede } from "./permisos";
import { claveZona } from "./zonas-foto";

const { pacientes, plantillasConsentimiento, consentimientosFirmados, consentimientoRevocatorias, solicitudesConsentimiento } = schema;

const FirmaSchema = z.object({
  pacienteId: z.coerce.number().int().positive(),
  plantillaId: z.coerce.number().int().positive(),
  procedimiento: z.string().max(200).optional(),
  decision: z.enum(["acepta", "rechaza"], "elige si el paciente acepta o no acepta"),
  relacion: z.enum(["paciente", "representante"]),
  firmanteNombre: z.string().min(3, "escribe el nombre completo de quien firma").max(120).optional(),
  firmanteDocumento: z.string().regex(/^[A-Za-z0-9-]{4,30}$/, "documento inválido (4–30 letras, números o guion)").optional(),
  parentesco: z.string().max(60).optional(),
  lectura: z.literal("on", "confirma que se leyó el texto completo y se resolvieron las dudas"),
  firma: z
    .string("falta la firma")
    .startsWith("data:image/png;base64,", "falta la firma")
    .max(300_000, "la firma es demasiado grande"),
  turnoId: z.coerce.number().int().positive().optional(),
});
const FirmaEnlaceSchema = FirmaSchema.omit({ pacienteId: true, plantillaId: true, turnoId: true, procedimiento: true }).extend({
  verificacion: z.string("escribe los últimos 4 dígitos del documento").trim().length(4, "escribe los últimos 4 dígitos del documento"),
});

type Firmante = { relacion: "paciente" | "representante"; firmanteNombre?: string; firmanteDocumento?: string; parentesco?: string };

/** Arma y guarda el documento firmado, con el texto copiado dentro, y genera su PDF inalterable. Lo usan la pantalla y el enlace. */
async function registrarFirma(o: {
  p: typeof pacientes.$inferSelect;
  plantilla: typeof plantillasConsentimiento.$inferSelect;
  procedimiento?: string | null;
  decision: "acepta" | "rechaza";
  firmante: Firmante;
  firma: string;
  medio: "pantalla" | "enlace";
  registradoPor?: number | null;
  profesionalId?: number | null;
  turnoId?: number | null;
  servicioId?: number | null;
}): Promise<{ id: number; error?: undefined } | { error: string }> {
  const { p, plantilla, firmante } = o;
  let nombre = `${p.nombres} ${p.apellidos}`;
  let documento = p.documento;
  if (firmante.relacion === "representante") {
    if (!firmante.firmanteNombre || !firmante.firmanteDocumento || !firmante.parentesco) return { error: "Para un representante indica su nombre, documento y parentesco." };
    nombre = firmante.firmanteNombre;
    documento = firmante.firmanteDocumento;
  }
  const [clinica, [pro], ip, agente] = await Promise.all([
    getNombreClinica(),
    o.profesionalId ? db.select({ nombre: schema.profesionales.nombre, registro: schema.profesionales.registro }).from(schema.profesionales).where(eq(schema.profesionales.id, o.profesionalId)) : [],
    ipActual(),
    agenteActual(),
  ]);
  const fecha = new Date();
  const texto = renderizarTexto(plantilla.texto, {
    paciente: `${p.nombres} ${p.apellidos}`,
    documento: `${p.tipoDocumento} ${p.documento}`,
    clinica,
    procedimiento: o.procedimiento ?? undefined,
    profesional: pro ? `${pro.nombre}${pro.registro ? ` (registro ${pro.registro})` : ""}` : null,
    fecha: fmtFecha(fecha),
  });
  const doc = {
    pacienteId: p.id,
    titulo: plantilla.nombre,
    version: plantilla.version,
    texto,
    procedimiento: plantilla.tipo === "procedimiento" ? (o.procedimiento ?? null) : null,
    decision: o.decision,
    firmanteNombre: nombre,
    firmanteDocumento: documento,
    firmanteRelacion: firmante.relacion,
    parentesco: firmante.relacion === "representante" ? (firmante.parentesco ?? null) : null,
    firma: o.firma,
    fecha,
  };
  const [nuevo] = await db
    .insert(consentimientosFirmados)
    .values({ ...doc, plantillaId: plantilla.id, tipo: plantilla.tipo, registradoPor: o.registradoPor ?? null, profesionalId: o.profesionalId ?? null, turnoId: o.turnoId ?? null, servicioId: o.servicioId ?? null, medio: o.medio, ip, agente, huella: huellaConsentimiento(doc) })
    .returning({ id: consentimientosFirmados.id });
  await pdfConsentimiento(nuevo.id, o.registradoPor ?? null);
  return { id: nuevo.id };
}

/** Registra un consentimiento firmado en pantalla, en la consulta. */
export async function firmarConsentimiento(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consentimientos");
  const parsed = FirmaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;

  const [[p], plantilla, [turno]] = await Promise.all([
    db.select().from(pacientes).where(eq(pacientes.id, d.pacienteId)),
    getPlantilla(d.plantillaId),
    d.turnoId ? db.select().from(schema.turnos).where(eq(schema.turnos.id, d.turnoId)) : [],
  ]);
  if (!p) return { error: "Paciente no encontrado." };
  if (!plantilla || !plantilla.activa) return { error: "Ese consentimiento ya no está disponible." };
  if (plantilla.tipo === "procedimiento" && !d.procedimiento) return { error: "Escribe el procedimiento al que se refiere el consentimiento." };
  if (d.turnoId && turno?.pacienteId !== p.id) return { error: "La cita no corresponde a este paciente." };

  const r = await registrarFirma({ p, plantilla, procedimiento: d.procedimiento, decision: d.decision, firmante: d, firma: d.firma, medio: "pantalla", registradoPor: u.id, profesionalId: u.profesionalId ?? turno?.profesionalId, turnoId: turno?.id, servicioId: turno?.servicioId });
  if (r.error !== undefined) return { error: r.error };
  // Si había un enlace pendiente para lo mismo, ya no hace falta.
  await db
    .update(solicitudesConsentimiento)
    .set({ estado: "firmado", consentimientoId: r.id })
    .where(and(eq(solicitudesConsentimiento.pacienteId, p.id), eq(solicitudesConsentimiento.plantillaId, plantilla.id), eq(solicitudesConsentimiento.estado, "pendiente"), turno ? eq(solicitudesConsentimiento.turnoId, turno.id) : undefined));
  await auditar(u, "consentimiento", { pacienteId: p.id, detalle: `Firmado en pantalla: ${plantilla.nombre} (n.º ${r.id})` });
  revalidatePath(`/pacientes/${p.id}`);
  redirect(`/pacientes/${p.id}/consentimiento/${r.id}`);
}

/** Firma del paciente desde su enlace personal (sin sesión). El token es la autorización: vence y se usa una sola vez. */
export async function firmarPorEnlace(_: ActionState, fd: FormData): Promise<ActionState> {
  const token = String(fd.get("token") ?? "");
  const s = await getSolicitudPorToken(token);
  if (!s || s.s.estado !== "pendiente" || s.s.venceEn < new Date()) return { error: "Este enlace ya se usó o venció. Escríbenos para enviarte uno nuevo." };
  const parsed = FirmaEnlaceSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  // Quien firma demuestra que es el paciente (o que lo conoce) con los últimos 4 dígitos del documento.
  if (s.p.documento.slice(-4).toUpperCase() !== d.verificacion.toUpperCase()) {
    await auditar({ nombre: "enlace de consentimiento" }, "acceso_denegado", { pacienteId: s.p.id, detalle: "Documento incorrecto al firmar por enlace" });
    await new Promise((ok) => setTimeout(ok, 600));
    return { error: "Los últimos 4 dígitos del documento no coinciden." };
  }
  // Se reserva la solicitud antes de firmar: dos toques seguidos no crean dos documentos.
  const [mia] = await db.update(solicitudesConsentimiento).set({ estado: "firmado" }).where(and(eq(solicitudesConsentimiento.id, s.s.id), eq(solicitudesConsentimiento.estado, "pendiente"))).returning({ id: solicitudesConsentimiento.id });
  if (!mia) return { error: "Este documento ya fue firmado." };
  const soltar = () => db.update(solicitudesConsentimiento).set({ estado: "pendiente" }).where(eq(solicitudesConsentimiento.id, s.s.id));
  let r: Awaited<ReturnType<typeof registrarFirma>>;
  try {
    r = await registrarFirma({ p: s.p, plantilla: s.plantilla, procedimiento: s.s.procedimiento, decision: d.decision, firmante: d, firma: d.firma, medio: "enlace", profesionalId: s.s.profesionalId, turnoId: s.s.turnoId, servicioId: s.s.servicioId });
  } catch (e) {
    await soltar();
    throw e;
  }
  if (r.error !== undefined) {
    await soltar();
    return { error: r.error };
  }
  await db.update(solicitudesConsentimiento).set({ consentimientoId: r.id }).where(eq(solicitudesConsentimiento.id, s.s.id));
  await auditar({ nombre: `${s.p.nombres} ${s.p.apellidos} (paciente)` }, "consentimiento", { pacienteId: s.p.id, detalle: `Firmado por enlace: ${s.plantilla.nombre} (n.º ${r.id}), ${d.decision}` });
  revalidatePath(`/pacientes/${s.p.id}`);
  redirect(`/firmar/${token}`);
}

const SolicitudSchema = z.object({ pacienteId: z.coerce.number().int().positive(), plantillaId: z.coerce.number().int().positive("elige el consentimiento"), turnoId: z.coerce.number().int().positive().optional(), procedimiento: z.string().trim().max(200).optional() });

/** Crea el enlace de firma y lo manda por WhatsApp. */
export async function solicitarFirma(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consentimientos");
  const parsed = SolicitudSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [plantilla, [turno]] = await Promise.all([getPlantilla(d.plantillaId), d.turnoId ? db.select().from(schema.turnos).where(eq(schema.turnos.id, d.turnoId)) : []]);
  if (!plantilla?.activa) return { error: "Ese consentimiento ya no está disponible." };
  if (plantilla.tipo === "procedimiento" && !d.procedimiento) return { error: "Escribe el procedimiento." };
  if (d.turnoId && turno?.pacienteId !== d.pacienteId) return { error: "La cita no corresponde a este paciente." };
  const s = await crearSolicitud({ ...d, profesionalId: turno?.profesionalId ?? u.profesionalId, servicioId: turno?.servicioId, creadoPor: u.id });
  const r = await enviarSolicitud(s.id, true);
  await auditar(u, "consentimiento", { pacienteId: d.pacienteId, detalle: `Enlace de firma: ${plantilla.nombre}${r.error ? ` (no enviado: ${r.error})` : ", enviado por WhatsApp"}` });
  revalidatePath(`/pacientes/${d.pacienteId}`);
  return { error: r.error && `El enlace quedó creado, pero no se envió: ${r.error}` };
}

export async function anularSolicitud(fd: FormData) {
  await requerir("consentimientos");
  const id = Number(fd.get("id"));
  const [s] = await db.update(solicitudesConsentimiento).set({ estado: "anulado" }).where(and(eq(solicitudesConsentimiento.id, id), eq(solicitudesConsentimiento.estado, "pendiente"))).returning({ pacienteId: solicitudesConsentimiento.pacienteId });
  if (s) revalidatePath(`/pacientes/${s.pacienteId}`);
}

/** Envía al paciente el PDF de lo que firmó. */
export async function reenviarPdfConsentimiento(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consentimientos");
  const id = z.coerce.number().int().positive().parse(fd.get("id"));
  const r = await reenviarConsentimiento(id, u.id);
  if (!r.error) await auditar(u, "consentimiento", { detalle: `Envió por WhatsApp el consentimiento n.º ${id}` });
  return r;
}

const RevocaSchema = z.object({
  consentimientoId: z.coerce.number().int().positive(),
  solicitante: z.string("escribe quién pide la revocatoria").trim().min(3, "escribe quién pide la revocatoria").max(120),
  motivo: z.string().max(1000).optional(),
});

/** El paciente retira su consentimiento: se anexa la revocatoria sin tocar el documento firmado. */
export async function revocarConsentimiento(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consentimientos");
  const parsed = RevocaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [c] = await db
    .select({ pacienteId: consentimientosFirmados.pacienteId, decision: consentimientosFirmados.decision })
    .from(consentimientosFirmados)
    .where(eq(consentimientosFirmados.id, d.consentimientoId));
  if (!c) return { error: "Consentimiento no encontrado." };
  if (c.decision !== "acepta") return { error: "Sólo se revoca un consentimiento aceptado." };
  const [nueva] = await db.insert(consentimientoRevocatorias).values({ ...d, registradoPor: u.id }).onConflictDoNothing().returning({ id: consentimientoRevocatorias.id });
  if (!nueva) return { error: "Este consentimiento ya estaba revocado." };
  await auditar(u, "consentimiento", { pacienteId: c.pacienteId, detalle: `Revocó el consentimiento n.º ${d.consentimientoId}` });
  revalidatePath(`/pacientes/${c.pacienteId}`);
  redirect(`/pacientes/${c.pacienteId}/consentimiento/${d.consentimientoId}`);
}

/** Elige qué zonas muestra el anexo de antes y después de un procedimiento. No toca el documento firmado. */
export async function elegirZonasConsentimiento(fd: FormData) {
  const u = await requerir("consentimientos");
  if (!puede(u.rol, "fotos")) throw new Error("Sin permiso");
  const id = z.coerce.number().int().positive().parse(fd.get("consentimientoId"));
  const zonas = z.array(z.string().max(120)).max(30).parse(fd.getAll("zona")).map(claveZona);
  const [c] = await db.select({ pacienteId: consentimientosFirmados.pacienteId, tipo: consentimientosFirmados.tipo }).from(consentimientosFirmados).where(eq(consentimientosFirmados.id, id));
  if (!c || c.tipo !== "procedimiento") return;
  const datos = { zonas, elegidasPor: u.id, fecha: new Date() };
  await db.insert(schema.consentimientoZonas).values({ consentimientoId: id, ...datos }).onConflictDoUpdate({ target: schema.consentimientoZonas.consentimientoId, set: datos });
  await auditar(u, "consentimiento", { pacienteId: c.pacienteId, detalle: `Fotos del consentimiento n.º ${id}: ${zonas.join(", ") || "ninguna zona"}` });
  revalidatePath(`/pacientes/${c.pacienteId}/consentimiento/${id}`);
}

/* ───────────── Administración de los textos ───────────── */

const PlantillaSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  tipo: z.enum(["datos", "atencion", "procedimiento", "imagenes", "difusion", "retiro"], "elige el tipo"),
  nombre: z.string().min(4, "nombre muy corto").max(120),
  texto: z.string().min(40, "el texto es muy corto").max(12000),
});

export async function guardarPlantilla(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("plantillas");
  const parsed = PlantillaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, ...d } = parsed.data;
  if (id) {
    const actual = await getPlantilla(id);
    if (!actual) return { error: "Plantilla no encontrada." };
    // Sólo sube la versión si cambió el texto: los documentos firmados guardan la versión que firmaron.
    const cambia = actual.texto !== d.texto;
    await db
      .update(plantillasConsentimiento)
      .set({ ...d, version: cambia ? sql`${plantillasConsentimiento.version} + 1` : actual.version, actualizadaEn: new Date() })
      .where(eq(plantillasConsentimiento.id, id));
  } else {
    await db.insert(plantillasConsentimiento).values(d);
  }
  revalidatePath("/consentimientos");
  redirect("/consentimientos?ok=1");
}

export async function alternarPlantilla(fd: FormData) {
  await requerir("plantillas");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;
  await db.update(plantillasConsentimiento).set({ activa: sql`not ${plantillasConsentimiento.activa}` }).where(eq(plantillasConsentimiento.id, id));
  revalidatePath("/consentimientos");
}

/** Desde «Consentimientos»: lleva a la pantalla de firma del paciente elegido. */
export async function firmarConPaciente(_: ActionState, form: FormData): Promise<ActionState> {
  await requerir("consentimientos");
  const id = Number(form.get("pacienteId"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Busca y elige un paciente de la lista." };
  redirect(`/pacientes/${id}/consentimiento`);
}

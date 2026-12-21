"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { fmtFecha } from "./fechas";
import { ipActual } from "./hc";
import { getNombreClinica, getPlantilla, huellaConsentimiento } from "./consentimientos";
import { renderizarTexto } from "./consentimiento-texto";

const { pacientes, plantillasConsentimiento, consentimientosFirmados, consentimientoRevocatorias } = schema;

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
});

/** Registra un consentimiento firmado en pantalla. El texto firmado queda copiado dentro del documento. */
export async function firmarConsentimiento(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consentimientos");
  const parsed = FirmaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;

  const [[p], plantilla, clinica] = await Promise.all([
    db.select().from(pacientes).where(eq(pacientes.id, d.pacienteId)),
    getPlantilla(d.plantillaId),
    getNombreClinica(),
  ]);
  if (!p) return { error: "Paciente no encontrado." };
  if (!plantilla || !plantilla.activa) return { error: "Ese consentimiento ya no está disponible." };
  if (plantilla.tipo === "procedimiento" && !d.procedimiento) return { error: "Escribe el procedimiento al que se refiere el consentimiento." };

  let nombre = `${p.nombres} ${p.apellidos}`;
  let documento = p.documento;
  if (d.relacion === "representante") {
    if (!d.firmanteNombre || !d.firmanteDocumento || !d.parentesco) return { error: "Para un representante indica su nombre, documento y parentesco." };
    nombre = d.firmanteNombre;
    documento = d.firmanteDocumento;
  }

  const fecha = new Date();
  const texto = renderizarTexto(plantilla.texto, {
    paciente: `${p.nombres} ${p.apellidos}`,
    documento: `${p.tipoDocumento} ${p.documento}`,
    clinica,
    procedimiento: d.procedimiento,
    fecha: fmtFecha(fecha),
  });
  const doc = {
    pacienteId: p.id,
    titulo: plantilla.nombre,
    version: plantilla.version,
    texto,
    procedimiento: plantilla.tipo === "procedimiento" ? (d.procedimiento ?? null) : null,
    decision: d.decision,
    firmanteNombre: nombre,
    firmanteDocumento: documento,
    firmanteRelacion: d.relacion,
    parentesco: d.relacion === "representante" ? (d.parentesco ?? null) : null,
    firma: d.firma,
    fecha,
  };
  const [nuevo] = await db
    .insert(consentimientosFirmados)
    .values({ ...doc, plantillaId: plantilla.id, tipo: plantilla.tipo, registradoPor: u.id, profesionalId: u.profesionalId, ip: await ipActual(), huella: huellaConsentimiento(doc) })
    .returning({ id: consentimientosFirmados.id });

  revalidatePath(`/pacientes/${p.id}`);
  redirect(`/pacientes/${p.id}/consentimiento/${nuevo.id}`);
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
  revalidatePath(`/pacientes/${c.pacienteId}`);
  redirect(`/pacientes/${c.pacienteId}/consentimiento/${d.consentimientoId}`);
}

/* ───────────── Administración de los textos ───────────── */

const PlantillaSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  tipo: z.enum(["datos", "atencion", "procedimiento", "imagenes"], "elige el tipo"),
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

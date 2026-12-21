"use server";

/** Dermatología: lesiones, controles y biopsias. Sólo el médico tratante (o con acceso de emergencia) escribe. */
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { accesoHC, auditar } from "./hc";
import { TECNICAS_BIOPSIA, TIPOS_LESION, ZONAS } from "./dermatologia-zonas";

const { lesiones, lesionSeguimientos, biopsias, fotosPaciente } = schema;

const LesionSchema = z.object({
  pacienteId: z.coerce.number().int().positive(),
  zona: z.enum(ZONAS.map((z) => z.k) as [string, ...string[]], "toca la zona en el mapa"),
  tipo: z.enum(TIPOS_LESION),
  descripcion: z.string().trim().min(3, "describe la lesión").max(1500),
  presuntivo: z.string().trim().max(160).optional(),
  tamanoMm: z.coerce.number().min(0).max(999).optional().or(z.literal("").transform(() => undefined)),
});

export async function crearLesion(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("historia");
  const parsed = LesionSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  if (!(await accesoHC(u, d.pacienteId)).ok) return { error: "No tienes acceso a esta historia clínica." };
  await db.transaction(async (tx) => {
    const [l] = await tx
      .insert(lesiones)
      .values({ pacienteId: d.pacienteId, zona: d.zona, tipo: d.tipo, descripcion: d.descripcion, presuntivo: d.presuntivo || null, creadaPor: u.id })
      .returning({ id: lesiones.id });
    await tx.insert(lesionSeguimientos).values({
      lesionId: l.id,
      nota: "Hallazgo inicial: " + d.descripcion,
      tamanoMm: d.tamanoMm == null ? null : d.tamanoMm.toFixed(1),
      registradoPor: u.id,
    });
  });
  await auditar(u, "registro_dermato", { pacienteId: d.pacienteId, detalle: `Nueva lesión en ${d.zona}` });
  revalidatePath(`/pacientes/${d.pacienteId}/dermatologia`);
  return { error: null };
}

const SegSchema = z.object({
  lesionId: z.coerce.number().int().positive(),
  nota: z.string().trim().min(3, "escribe la nota del control").max(1500),
  tamanoMm: z.coerce.number().min(0).max(999).optional().or(z.literal("").transform(() => undefined)),
  fotoId: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  estado: z.enum(["vigilancia", "tratada", "resuelta"]),
});

export async function agregarSeguimiento(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("historia");
  const parsed = SegSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [l] = await db.select().from(lesiones).where(eq(lesiones.id, d.lesionId));
  if (!l) return { error: "Lesión no encontrada." };
  if (!(await accesoHC(u, l.pacienteId)).ok) return { error: "No tienes acceso a esta historia clínica." };
  if (d.fotoId) {
    const [f] = await db.select({ id: fotosPaciente.id }).from(fotosPaciente).where(and(eq(fotosPaciente.id, d.fotoId), eq(fotosPaciente.pacienteId, l.pacienteId)));
    if (!f) return { error: "Esa foto no es de este paciente." };
  }
  await db.insert(lesionSeguimientos).values({
    lesionId: l.id,
    nota: d.nota,
    tamanoMm: d.tamanoMm == null ? null : d.tamanoMm.toFixed(1),
    fotoId: d.fotoId ?? null,
    registradoPor: u.id,
  });
  if (d.estado !== l.estado) await db.update(lesiones).set({ estado: d.estado }).where(eq(lesiones.id, l.id));
  await auditar(u, "registro_dermato", { pacienteId: l.pacienteId, detalle: `Control de lesión #${l.id}` });
  revalidatePath(`/pacientes/${l.pacienteId}/dermatologia`);
  return { error: null };
}

const BiopsiaSchema = z.object({
  pacienteId: z.coerce.number().int().positive(),
  lesionId: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  tecnica: z.enum(Object.keys(TECNICAS_BIOPSIA) as [keyof typeof TECNICAS_BIOPSIA]),
  sitio: z.string().trim().min(2, "indica el sitio").max(120),
  laboratorio: z.string().trim().max(120).optional(),
});

export async function registrarBiopsia(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("historia");
  const parsed = BiopsiaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  if (!(await accesoHC(u, d.pacienteId)).ok) return { error: "No tienes acceso a esta historia clínica." };
  if (d.lesionId) {
    const [l] = await db.select({ p: lesiones.pacienteId }).from(lesiones).where(eq(lesiones.id, d.lesionId));
    if (!l || l.p !== d.pacienteId) return { error: "La lesión no es de este paciente." };
  }
  await db.insert(biopsias).values({ pacienteId: d.pacienteId, lesionId: d.lesionId ?? null, tecnica: d.tecnica, sitio: d.sitio, laboratorio: d.laboratorio || null, tomadaPor: u.id });
  await auditar(u, "registro_dermato", { pacienteId: d.pacienteId, detalle: `Biopsia ${d.tecnica}: ${d.sitio}` });
  revalidatePath(`/pacientes/${d.pacienteId}/dermatologia`);
  return { error: null };
}

const ResultadoSchema = z.object({ id: z.coerce.number().int().positive(), resultado: z.string().trim().min(3, "escribe el resultado de patología").max(4000) });

/** El resultado se registra una sola vez; si hay que corregirlo, se deja constancia en una nueva nota clínica. */
export async function registrarResultadoBiopsia(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("historia");
  const parsed = ResultadoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [b] = await db.select().from(biopsias).where(eq(biopsias.id, parsed.data.id));
  if (!b) return { error: "Biopsia no encontrada." };
  if (!(await accesoHC(u, b.pacienteId)).ok) return { error: "No tienes acceso a esta historia clínica." };
  const upd = await db
    .update(biopsias)
    .set({ resultado: parsed.data.resultado, estado: "recibida", resultadoEn: sql`now()` })
    .where(and(eq(biopsias.id, b.id), eq(biopsias.estado, "pendiente")))
    .returning({ id: biopsias.id });
  if (!upd.length) return { error: "Esta biopsia ya tiene resultado." };
  await auditar(u, "registro_dermato", { pacienteId: b.pacienteId, detalle: `Resultado de biopsia #${b.id}` });
  revalidatePath(`/pacientes/${b.pacienteId}/dermatologia`);
  return { error: null };
}

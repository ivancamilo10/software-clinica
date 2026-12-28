"use server";

/** Paso 7: acceso de emergencia ("romper el vidrio") y enmiendas a consultas firmadas. */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { accesoHC, auditar, HORAS_EMERGENCIA, TIPOS_EMERGENCIA } from "./hc";
import { FichaAparatologiaDatosSchema, FichaAparatologiaInputSchema } from "./ficha-aparatologia";
import { FichaNutricionalInputSchema } from "./ficha-nutricional";

const { accesosEmergencia, consultas, enmiendas } = schema;

const EmergenciaSchema = z.object({
  pacienteId: z.coerce.number().int().positive(),
  tipo: z.enum(TIPOS_EMERGENCIA, "elige el tipo de acceso"),
  motivo: z.string().trim().min(20, "explica el motivo (mínimo 20 letras): quedará auditado").max(1000),
});

export async function accesoEmergencia(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("historia");
  const parsed = EmergenciaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const hasta = new Date(Date.now() + HORAS_EMERGENCIA * 3_600_000);
  await db.insert(accesosEmergencia).values({ ...d, usuarioId: u.id, hasta });
  await auditar(u, "acceso_emergencia", { pacienteId: d.pacienteId, detalle: `${d.tipo}: ${d.motivo}` });
  revalidatePath(`/pacientes/${d.pacienteId}`);
  const seccion = z.enum(["mapa-facial", "dermatologia", "aparatologia", "nutricion"]).safeParse(fd.get("seccion"));
  redirect(`/pacientes/${d.pacienteId}${seccion.success ? `/${seccion.data}` : ""}`);
}

export async function guardarFichaAparatologia(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("clinico");
  const parsed = FichaAparatologiaInputSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { pacienteId, ...datos } = parsed.data;
  const acceso = await accesoHC(u, pacienteId);
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó guardar la ficha de tratamiento con aparatología sin acceso a la historia" });
    return { error: "No tienes acceso a la historia clínica de este paciente." };
  }
  const datosGuardados: Record<string, string> = {};
  for (const campo of Object.keys(FichaAparatologiaDatosSchema.shape) as (keyof typeof datos)[]) {
    datosGuardados[campo] = datos[campo] ?? "";
  }
  await db
    .insert(schema.fichasAparatologia)
    .values({ pacienteId, datos: datosGuardados, actualizadoPor: u.id })
    .onConflictDoUpdate({
      target: schema.fichasAparatologia.pacienteId,
      set: { datos: datosGuardados, actualizadoPor: u.id, actualizadoEn: new Date() },
    });
  await auditar(u, "guardar_ficha_aparatologia", { pacienteId, detalle: "Guardó la ficha editable de tratamiento con aparatología" });
  revalidatePath(`/pacientes/${pacienteId}/aparatologia`);
  revalidatePath(`/pacientes/${pacienteId}`);
  return { error: null };
}

export async function guardarFichaNutricional(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("clinico");
  const valores = {
    ...formToObject(fd),
    objetivos: fd.getAll("objetivos").filter((v): v is string => typeof v === "string"),
  };
  const parsed = FichaNutricionalInputSchema.safeParse(valores);
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { pacienteId, ...datos } = parsed.data;
  const acceso = await accesoHC(u, pacienteId);
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó guardar la ficha nutricional sin acceso a la historia" });
    return { error: "No tienes acceso a la historia clínica de este paciente." };
  }
  const datosGuardados = {
    ...datos,
    motivoConsulta: datos.motivoConsulta ?? "",
    objetivoOtros: datos.objetivoOtros ?? "",
    pesoKg: datos.pesoKg ?? "",
    tallaM: datos.tallaM ?? "",
    pesoHabitual: datos.pesoHabitual ?? "",
    pesoIdeal: datos.pesoIdeal ?? "",
    diagnosticoNutricional: datos.diagnosticoNutricional ?? "",
    objetivoNutricional: datos.objetivoNutricional ?? "",
    planLunes: datos.planLunes ?? "",
    planMartes: datos.planMartes ?? "",
    planMiercoles: datos.planMiercoles ?? "",
    planJueves: datos.planJueves ?? "",
    planViernes: datos.planViernes ?? "",
    planSabado: datos.planSabado ?? "",
    planDomingo: datos.planDomingo ?? "",
    recomendacionesGenerales: datos.recomendacionesGenerales ?? "",
    recomendacionesEspecificas: datos.recomendacionesEspecificas ?? "",
    recomendacionesSnacks: datos.recomendacionesSnacks ?? "",
  };
  await db
    .insert(schema.fichasNutricion)
    .values({ pacienteId, datos: datosGuardados, actualizadoPor: u.id })
    .onConflictDoUpdate({
      target: schema.fichasNutricion.pacienteId,
      set: { datos: datosGuardados, actualizadoPor: u.id, actualizadoEn: new Date() },
    });
  await auditar(u, "guardar_ficha_nutricion", { pacienteId, detalle: "Guardó la ficha nutricional del paciente" });
  revalidatePath(`/pacientes/${pacienteId}/nutricion`);
  revalidatePath(`/pacientes/${pacienteId}`);
  return { error: null };
}

const EnmiendaSchema = z.object({
  consultaId: z.coerce.number().int().positive(),
  motivo: z.string().trim().min(5, "indica por qué se corrige").max(200),
  texto: z.string().trim().min(5, "escribe la corrección o el agregado").max(5000),
});

/** Sólo el autor de la consulta la enmienda; otro médico registra una consulta nueva. */
export async function crearEnmienda(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consultar");
  const parsed = EnmiendaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [c] = await db.select({ pacienteId: consultas.pacienteId, profesionalId: consultas.profesionalId }).from(consultas).where(eq(consultas.id, d.consultaId));
  if (!c) return { error: "Consulta no encontrada." };
  if (!u.profesionalId || c.profesionalId !== u.profesionalId) return { error: "Sólo el profesional que firmó la consulta puede agregarle una nota aclaratoria." };
  if (!(await accesoHC(u, c.pacienteId)).ok) return { error: "No tienes acceso a esta historia clínica." };

  const [pro] = await db.select({ registro: schema.profesionales.registro }).from(schema.profesionales).where(eq(schema.profesionales.id, u.profesionalId));
  if (!pro?.registro) return { error: "Falta tu registro profesional en tu ficha: sin él no se puede firmar la nota aclaratoria." };

  const [e] = await db.insert(enmiendas).values({ ...d, profesionalId: u.profesionalId }).returning({ id: enmiendas.id });
  await auditar(u, "enmienda", { pacienteId: c.pacienteId, consultaId: d.consultaId, detalle: `Nota aclaratoria #${e.id}: ${d.motivo}` });
  revalidatePath(`/pacientes/${c.pacienteId}`);
  redirect(`/pacientes/${c.pacienteId}#consulta-${d.consultaId}`);
}

/** Pasa la historia a archivo pasivo (o la reactiva). No borra nada: sólo sale de las listas de uso diario. */
export async function archivarHistoria(fd: FormData) {
  const u = await requerir("configuracion");
  const id = z.coerce.number().int().positive().parse(fd.get("id"));
  const [p] = await db.select({ archivadoEn: schema.pacientes.archivadoEn, retencion: schema.pacientes.fechaRetencionMinima }).from(schema.pacientes).where(eq(schema.pacientes.id, id));
  if (!p) return;
  await db.update(schema.pacientes).set({ archivadoEn: p.archivadoEn ? null : new Date() }).where(eq(schema.pacientes.id, id));
  await auditar(u, "archivar_hc", { pacienteId: id, detalle: p.archivadoEn ? "Reactivó la historia" : `Pasó la historia a archivo pasivo${p.retencion ? ` (se conserva al menos hasta ${p.retencion})` : ""}` });
  revalidatePath(`/pacientes/${id}`);
  revalidatePath("/pacientes");
}

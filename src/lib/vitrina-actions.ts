"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { consentimientoVigente } from "./fotos";
import { auditar } from "./hc";
import { claveZona } from "./zonas-foto";

const { casosVitrina, fotosPaciente, pacientes } = schema;

const Par = z.object({
  pacienteId: z.coerce.number().int().positive(),
  antesId: z.coerce.number().int().positive(),
  despuesId: z.coerce.number().int().positive(),
  titulo: z.string("escribe un título").trim().min(3, "escribe un título").max(80),
});
const SIN_PERMISO = "Falta que el paciente firme la autorización para mostrar y publicar sus resultados.";

/** Las dos fotos son de ese paciente y el título no lo identifica. */
async function revisar(d: z.infer<typeof Par>): Promise<string | null> {
  const [fotos, [p]] = await Promise.all([
    db.select({ id: fotosPaciente.id, tipo: fotosPaciente.tipo }).from(fotosPaciente).where(and(eq(fotosPaciente.pacienteId, d.pacienteId), inArray(fotosPaciente.id, [d.antesId, d.despuesId]))),
    db.select({ nombres: pacientes.nombres, apellidos: pacientes.apellidos, documento: pacientes.documento }).from(pacientes).where(eq(pacientes.id, d.pacienteId)),
  ]);
  if (!p || fotos.find((f) => f.id === d.antesId)?.tipo !== "antes" || fotos.find((f) => f.id === d.despuesId)?.tipo !== "despues") return "Esas fotos no corresponden a este paciente.";
  const palabras = claveZona(d.titulo).split(/[^\p{L}\p{N}]+/u);
  if (`${p.nombres} ${p.apellidos} ${p.documento}`.toLowerCase().split(/\s+/).some((x) => x.length > 3 && palabras.includes(x))) return "El título no puede llevar el nombre ni el documento del paciente.";
  return null;
}

/** Se llama antes de crear el video o la imagen: comprueba la autorización y deja constancia de quién lo hizo y para qué. */
export async function autorizarCompartir(datos: { pacienteId: number; antesId: number; despuesId: number; titulo: string; uso: "paciente" | "publicar"; formato: "video" | "imagen" }): Promise<{ error: string | null }> {
  const u = await requerir("fotos");
  const p = Par.extend({ uso: z.enum(["paciente", "publicar"]), formato: z.enum(["video", "imagen"]) }).safeParse(datos);
  if (!p.success) return { error: primerError(p.error) };
  const d = p.data;
  const error = await revisar(d);
  if (error) return { error };
  if (d.uso === "publicar" && !(await consentimientoVigente(d.pacienteId, "difusion"))) return { error: SIN_PERMISO };
  await auditar(u, "exportar", { pacienteId: d.pacienteId, detalle: `Creó ${d.formato === "video" ? "un video" : "una imagen"} de antes y después (fotos n.º ${d.antesId} y ${d.despuesId}) ${d.uso === "publicar" ? "para publicar" : "para el paciente"}` });
  return { error: null };
}

export async function agregarAVitrina(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("fotos");
  const p = Par.safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const error = await revisar(p.data);
  if (error) return { error };
  if (!(await consentimientoVigente(p.data.pacienteId, "difusion"))) return { error: SIN_PERMISO };
  const datos = { ...p.data, creadoPor: u.id, creadoEn: new Date(), retiradoEn: null };
  await db.insert(casosVitrina).values(datos).onConflictDoUpdate({ target: [casosVitrina.antesId, casosVitrina.despuesId], set: datos });
  await auditar(u, "exportar", { pacienteId: p.data.pacienteId, detalle: `Agregó a la vitrina las fotos n.º ${p.data.antesId} y ${p.data.despuesId}` });
  revalidatePath("/vitrina");
  revalidatePath(`/pacientes/${p.data.pacienteId}/fotos`);
  return { error: null };
}

export async function quitarDeVitrina(fd: FormData) {
  const u = await requerir("fotos");
  const [c] = await db
    .update(casosVitrina)
    .set({ retiradoEn: new Date() })
    .where(and(eq(casosVitrina.id, Number(fd.get("id"))), isNull(casosVitrina.retiradoEn)))
    .returning({ pacienteId: casosVitrina.pacienteId });
  if (!c) return;
  await auditar(u, "exportar", { pacienteId: c.pacienteId, detalle: "Quitó un caso de la vitrina" });
  revalidatePath("/vitrina");
  revalidatePath(`/pacientes/${c.pacienteId}/fotos`);
}

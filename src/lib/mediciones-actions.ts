"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { calcularCambio, MAX_ZONAS, type Modo } from "./foto-medida";
import { accesoHC, auditar } from "./hc";
import { claveZona } from "./zonas-foto";

const { medicionesFoto, fotosPaciente } = schema;

const fraccion = z.number().min(0).max(1);
const lectura = z.object({ area: z.number().min(0).max(100), tono: z.number().min(0).max(150) });
const Resultado = z.object({
  zonas: z.array(z.object({ x: fraccion, y: fraccion, rx: fraccion, ry: fraccion })).min(1).max(MAX_ZONAS),
  antes: lectura,
  despues: lectura,
  avisos: z.array(z.string().max(160)).max(5),
});
const Guardar = z.object({
  pacienteId: z.coerce.number().int().positive(),
  antesId: z.coerce.number().int().positive(),
  despuesId: z.coerce.number().int().positive(),
  modo: z.enum(["mancha", "rojo"]),
  nota: z.string().trim().max(500, "la nota es muy larga").optional(),
  resultado: z.string().max(4000),
});

/** Guarda la comparación que el profesional ya vio en pantalla. */
export async function guardarMedicion(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("clinico");
  const p = Guardar.safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const d = p.data;
  let crudo: unknown;
  try {
    crudo = JSON.parse(d.resultado);
  } catch {}
  const r = Resultado.safeParse(crudo);
  if (!r.success) return { error: "Vuelve a medir antes de guardar." };
  if (!(await accesoHC(u, d.pacienteId)).ok) return { error: "No tienes acceso a esta historia clínica." };
  const fotos = await db
    .select({ id: fotosPaciente.id, tipo: fotosPaciente.tipo, zona: fotosPaciente.zona })
    .from(fotosPaciente)
    .where(and(eq(fotosPaciente.pacienteId, d.pacienteId), inArray(fotosPaciente.id, [d.antesId, d.despuesId])));
  const [a, b] = [fotos.find((f) => f.id === d.antesId && f.tipo === "antes"), fotos.find((f) => f.id === d.despuesId && f.tipo === "despues")];
  if (!a || !b || claveZona(a.zona ?? "") !== claveZona(b.zona ?? "")) return { error: "Esas fotos no son un antes y un después de este paciente." };
  const completa = (l: { area: number; tono: number }) => ({ ...l, carga: (l.area * l.tono) / 100 });
  const cambio = calcularCambio(completa(r.data.antes), completa(r.data.despues), d.modo as Modo);
  if (cambio == null) return { error: "En la foto de antes no se distingue algo que medir." };
  const [n] = await db
    .insert(medicionesFoto)
    .values({
      pacienteId: d.pacienteId,
      antesId: a.id,
      despuesId: b.id,
      modo: d.modo,
      zonas: r.data.zonas,
      areaAntes: r.data.antes.area,
      areaDespues: r.data.despues.area,
      tonoAntes: r.data.antes.tono,
      tonoDespues: r.data.despues.tono,
      cambio,
      avisos: r.data.avisos,
      nota: d.nota || null,
      autor: u.nombre.slice(0, 120),
      registradoPor: u.id,
    })
    .returning({ id: medicionesFoto.id });
  await auditar(u, "registro_dermato", { pacienteId: d.pacienteId, detalle: `Comparación de fotos n.º ${n.id} guardada (fotos ${a.id} y ${b.id})` });
  revalidatePath(`/pacientes/${d.pacienteId}`, "layout");
  return { error: null };
}

export async function anularMedicion(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("clinico");
  const p = z.object({ id: z.coerce.number().int().positive(), motivo: z.string().trim().min(5, "escribe el motivo de la anulación").max(300) }).safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const [x] = await db.select({ pacienteId: medicionesFoto.pacienteId }).from(medicionesFoto).where(eq(medicionesFoto.id, p.data.id));
  if (!x || !(await accesoHC(u, x.pacienteId)).ok) return { error: "Comparación no encontrada." };
  const r = await db
    .update(medicionesFoto)
    .set({ anuladaEn: sql`now()`, anuladaPor: u.nombre.slice(0, 120), motivoAnulacion: p.data.motivo })
    .where(and(eq(medicionesFoto.id, p.data.id), isNull(medicionesFoto.anuladaEn)))
    .returning({ id: medicionesFoto.id });
  if (!r.length) return { error: "Esta comparación ya estaba anulada." };
  await auditar(u, "registro_dermato", { pacienteId: x.pacienteId, detalle: `Comparación de fotos n.º ${p.data.id} anulada` });
  revalidatePath(`/pacientes/${x.pacienteId}`, "layout");
  return { error: null };
}

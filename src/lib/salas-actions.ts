"use server";

/** Consultorios y catálogo operativo de servicios: duración, salas compatibles, consentimiento, IVA, preparación e indicaciones. */
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, idsDe, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { requerirSede } from "./sede";
import { enviarIndicaciones } from "./indicaciones";
import { leerDias } from "./seguimiento-reglas";

const { salas, servicioSalas, servicios } = schema;

const SalaSchema = z.object({ id: z.coerce.number().int().positive().optional(), nombre: z.string("ponle un nombre").trim().min(2, "ponle un nombre").max(80), descripcion: z.string().trim().max(200).optional() });

export async function guardarSala(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("salas");
  const sede = await requerirSede();
  const p = SalaSchema.safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const { id, ...d } = p.data;
  const [dup] = await db.select({ id: salas.id }).from(salas).where(and(eq(salas.sedeId, sede.id), sql`lower(${salas.nombre}) = lower(${d.nombre})`));
  if (dup && dup.id !== id) return { error: "Ya hay una sala con ese nombre en esta sede." };
  if (id) await db.update(salas).set({ nombre: d.nombre, descripcion: d.descripcion ?? null }).where(and(eq(salas.id, id), eq(salas.sedeId, sede.id)));
  else await db.insert(salas).values({ ...d, sedeId: sede.id });
  revalidatePath("/salas");
  return { error: null };
}

export async function alternarSala(fd: FormData) {
  await requerir("salas");
  const sede = await requerirSede();
  await db.update(salas).set({ activa: sql`not ${salas.activa}` }).where(and(eq(salas.id, Number(fd.get("id"))), eq(salas.sedeId, sede.id)));
  revalidatePath("/salas");
}

const ServicioSchema = z.object({
  id: z.coerce.number().int().positive(),
  duracion: z.coerce.number().int().min(10, "mínimo 10 minutos").max(240, "máximo 240 minutos").optional(),
  plantillaConsentimientoId: z.coerce.number().int().positive().optional(),
  ivaPorcentaje: z.coerce.number().int().refine((n) => [0, 5, 19].includes(n), "el IVA es 0, 5 o 19 %").default(0),
  preparacion: z.string().trim().max(1500).optional(),
  indicaciones: z.string().trim().max(3000).optional(),
  seguimiento: z.enum(["automatico", "no", "dias"]).default("automatico"),
  seguimientoDias: z.string().trim().max(40).optional(),
  volverDias: z.coerce.number().int().min(14, "para volver, mínimo 14 días").max(730, "para volver, máximo 730 días").optional(),
});

export async function configurarServicio(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("salas");
  const p = ServicioSchema.safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const { id, ...d } = p.data;
  const dias = leerDias(d.seguimientoDias);
  if (d.seguimiento === "dias" && !dias?.length) return { error: "Escribe los días de seguimiento separados por comas. Ej. 1, 7, 30." };
  const salaIds = idsDe(fd, "salaIds");
  await db.transaction(async (tx) => {
    await tx
      .update(servicios)
      .set({
        duracion: d.duracion ?? null,
        plantillaConsentimientoId: d.plantillaConsentimientoId ?? null,
        ivaPorcentaje: d.ivaPorcentaje,
        preparacion: d.preparacion ?? null,
        indicaciones: d.indicaciones ?? null,
        seguimientoDias: d.seguimiento === "automatico" ? null : d.seguimiento === "no" ? "" : dias!.join(", "),
        volverDias: d.volverDias ?? null,
        agendableWhatsapp: fd.get("agendableWhatsapp") === "on",
        precioPublico: fd.get("precioPublico") === "on",
      })
      .where(eq(servicios.id, id));
    await tx.delete(servicioSalas).where(eq(servicioSalas.servicioId, id));
    if (salaIds.length) await tx.insert(servicioSalas).values(salaIds.map((salaId) => ({ servicioId: id, salaId })));
  });
  revalidatePath("/salas");
  return { error: null };
}

export async function mandarIndicaciones(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("operarAgenda");
  return enviarIndicaciones(z.coerce.number().int().positive().parse(fd.get("turnoId")));
}

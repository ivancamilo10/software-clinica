"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";

const { notasPaciente } = schema;

export async function crearNota(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("tareas");
  const d = z
    .object({ pacienteId: z.coerce.number().int().positive(), tipo: z.enum(["tarea", "alerta"]), texto: z.string("escribe el texto").trim().min(3, "escribe el texto").max(300), para: z.iso.date("revisa la fecha").optional() })
    .safeParse(formToObject(fd));
  if (!d.success) return { error: primerError(d.error) };
  await db.insert(notasPaciente).values({ ...d.data, para: d.data.tipo === "tarea" ? d.data.para : null, autorId: u.id });
  revalidatePath(`/pacientes/${d.data.pacienteId}`, "layout");
  revalidatePath("/tareas");
  return { error: null };
}

/** Tarea hecha o alerta retirada. No se borra: queda quién la cerró. */
export async function cerrarNota(fd: FormData) {
  const u = await requerir("tareas");
  const [n] = await db
    .update(notasPaciente)
    .set({ cerradaEn: new Date(), cerradaPor: u.id })
    .where(and(eq(notasPaciente.id, Number(fd.get("id"))), isNull(notasPaciente.cerradaEn)))
    .returning({ pacienteId: notasPaciente.pacienteId });
  if (!n) return;
  revalidatePath(`/pacientes/${n.pacienteId}`, "layout");
  revalidatePath("/tareas");
}

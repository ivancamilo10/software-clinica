"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { responderComoAsesora } from "./whatsapp";

const { waConversaciones, waReglas } = schema;

const Respuesta = z.object({ id: z.coerce.number().int().positive(), texto: z.string().trim().min(1, "escribe el mensaje").max(4000) });

export async function responderChat(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("chat");
  const parsed = Respuesta.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const r = await responderComoAsesora(parsed.data.id, u.id, parsed.data.texto);
  if (r.error) return { error: r.error };
  revalidatePath(`/chat/${parsed.data.id}`);
  revalidatePath("/chat");
  return { error: null };
}

/** Abrir la conversación la marca como leída. */
export async function marcarLeida(id: number) {
  await requerir("chat");
  await db.update(waConversaciones).set({ noLeidos: 0 }).where(eq(waConversaciones.id, id));
}

export async function cambiarEstadoChat(fd: FormData) {
  await requerir("chat");
  const id = Number(fd.get("id"));
  const estado = fd.get("estado") === "cerrada" ? "cerrada" : "abierta";
  if (!Number.isInteger(id) || id <= 0) return;
  await db.update(waConversaciones).set({ estado }).where(eq(waConversaciones.id, id));
  revalidatePath("/chat");
  redirect(estado === "cerrada" ? "/chat" : `/chat/${id}`);
}

const Regla = z.object({
  id: z.coerce.number().int().positive().optional(),
  nombre: z.string().min(3, "nombre muy corto").max(80),
  palabras: z.string().min(2, "escribe al menos una palabra clave").max(500),
  respuesta: z.string().min(5, "respuesta muy corta").max(1500),
});

export async function guardarRegla(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("revisionChat");
  const parsed = Regla.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, ...d } = parsed.data;
  if (id) await db.update(waReglas).set(d).where(eq(waReglas.id, id));
  else await db.insert(waReglas).values(d);
  revalidatePath("/chat/revision");
  redirect("/chat/revision?ok=1");
}

export async function alternarRegla(fd: FormData) {
  await requerir("revisionChat");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;
  await db.update(waReglas).set({ activa: sql`not ${waReglas.activa}` }).where(eq(waReglas.id, id));
  revalidatePath("/chat/revision");
}

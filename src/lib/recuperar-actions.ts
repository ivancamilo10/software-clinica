"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { requerir } from "./auth";

/** Deja la marca de que se le escribió, de que no quiere mensajes o de que se le puede volver a escribir. */
export async function marcarContacto(pacienteId: number, tipo: "escrito" | "no_escribir" | "incluir") {
  const u = await requerir("tareas");
  const d = z.object({ pacienteId: z.number().int().positive(), tipo: z.enum(["escrito", "no_escribir", "incluir"]) }).parse({ pacienteId, tipo });
  await db.insert(schema.contactosRecuperacion).values({ ...d, usuarioId: u.id });
  revalidatePath("/recuperar");
}

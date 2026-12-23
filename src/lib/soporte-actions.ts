"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { TIPOS_SOPORTE } from "./ayuda";
import { leerConfig } from "./configuracion";
import { enviarCorreo } from "./correo";
import { modo } from "./modos";

const { solicitudesSoporte } = schema;
const Pedido = z.object({
  tipo: z.enum(TIPOS_SOPORTE.map((t) => t.v) as [string, ...string[]], "elige qué pasó"),
  pantalla: z.string().max(60).optional(),
  detalle: z.string("cuéntanos qué pasó").trim().min(10, "cuéntanos un poco más").max(2000),
  urgente: z.literal("on").optional(),
});

export async function pedirSoporte(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("guia");
  const r = Pedido.safeParse(formToObject(fd));
  if (!r.success) return { error: primerError(r.error) };
  const [{ n }] = await db.select({ n: count() }).from(solicitudesSoporte).where(and(eq(solicitudesSoporte.usuarioId, u.id), gte(solicitudesSoporte.creadaEn, new Date(Date.now() - 3_600_000))));
  if (n >= 10) return { error: "Ya enviaste varios reportes en la última hora. Espera la respuesta." };
  const [s] = await db.insert(solicitudesSoporte).values({ usuarioId: u.id, ...r.data, urgente: !!r.data.urgente }).returning({ id: solicitudesSoporte.id });
  const { correo } = await leerConfig("soporte");
  // El aviso por correo es un extra: el reporte ya quedó guardado y la administración lo ve aquí.
  if (correo && modo("correo") === "real")
    await enviarCorreo({ para: [correo], asunto: `${r.data.urgente ? "Urgente: " : ""}soporte n.º ${s.id}`, texto: `Hay un nuevo reporte de ${u.nombre}. Ábrelo en ${process.env.APP_URL ?? ""}/ayuda`, clave: `soporte-${s.id}` }).catch((e) => console.error("Aviso de soporte", e));
  revalidatePath("/ayuda");
  return { error: null };
}

export async function responderSoporte(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("configuracion");
  const r = z.object({ id: z.coerce.number().int().positive(), respuesta: z.string("escribe la respuesta").trim().min(2, "escribe la respuesta").max(2000) }).safeParse(formToObject(fd));
  if (!r.success) return { error: primerError(r.error) };
  await db.update(solicitudesSoporte).set({ respuesta: r.data.respuesta, estado: "resuelta", respondidaPor: u.id, respondidaEn: new Date() }).where(eq(solicitudesSoporte.id, r.data.id));
  revalidatePath("/ayuda");
  return { error: null };
}

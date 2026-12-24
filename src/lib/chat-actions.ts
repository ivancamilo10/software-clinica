"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { after } from "next/server";
import { atender, enviarAnamnesisPendientes, faqPermitida } from "./asistente";
import { analizarConversaciones } from "./calidad";
import { auditar } from "./hc";
import { ErrorServicio, mensajeSinConfigurar, modo, proveedorWhatsapp } from "./modos";
import { cerrarSesion, enviarPorPuente, iniciarSesion } from "./puente";
import { normalizarCelular } from "./telefono";
import { registrarEntrante, registrarEvento, responderComoAsesora } from "./whatsapp";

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

const idDe = (fd: FormData) => z.coerce.number().int().positive().parse(fd.get("id"));

/** La asesora toma el caso: el asistente se calla y queda a su nombre. */
export async function tomarChat(fd: FormData) {
  const u = await requerir("chat");
  const id = idDe(fd);
  const [c] = await db.update(waConversaciones).set({ modo: "humano", asesoraId: u.id, estado: "abierta", contexto: null }).where(eq(waConversaciones.id, id)).returning({ id: waConversaciones.id });
  if (c) await registrarEvento(id, "tomada", { usuarioId: u.id });
  revalidatePath("/chat", "layout");
}

/** Devuelve el caso al asistente automático. */
export async function devolverAlBot(fd: FormData) {
  const u = await requerir("chat");
  const id = idDe(fd);
  await db.update(waConversaciones).set({ modo: "bot", contexto: null, prioridad: "normal", motivoEscalamiento: null, resumenEscalamiento: null, escaladaEn: null, noLeidos: 0 }).where(eq(waConversaciones.id, id));
  await registrarEvento(id, "devuelta", { usuarioId: u.id });
  revalidatePath("/chat", "layout");
}

export async function cambiarEstadoChat(fd: FormData) {
  const u = await requerir("chat");
  const id = idDe(fd);
  const cerrar = fd.get("estado") === "cerrada";
  await db
    .update(waConversaciones)
    .set(cerrar ? { estado: "cerrada", contexto: null, noLeidos: 0 } : { estado: "abierta", modo: "humano", asesoraId: u.id })
    .where(eq(waConversaciones.id, id));
  await registrarEvento(id, cerrar ? "cerrada" : "tomada", { usuarioId: u.id });
  if (cerrar) after(() => analizarConversaciones(5).catch((e) => console.error("Calidad:", e)));
  revalidatePath("/chat", "layout");
  redirect(cerrar ? "/chat" : `/chat/${id}`);
}

/** Simulador: escribe como si fuera el paciente. Pasa por el mismo camino que un mensaje real de WhatsApp. */
export async function simularMensaje(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("chat");
  if (modo("whatsapp") === "real") return { error: "El simulador sólo funciona en modo de prueba: con WhatsApp real, estos mensajes le llegarían a una persona." };
  const p = z
    .object({ telefono: z.string().transform((t) => normalizarCelular(t) ?? "").refine((t) => t, "escribe un celular de 10 dígitos, o con + e indicativo si es de otro país"), texto: z.string("escribe el mensaje").trim().min(1, "escribe el mensaje").max(2000), nombre: z.string().max(80).optional() })
    .safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const conv = await registrarEntrante({ ...p.data, simulada: true });
  if (conv) await atender(conv.id, p.data.texto);
  revalidatePath("/chat", "layout");
  return { error: null };
}

/** Manda ya el cuestionario previo de una cita. */
export async function mandarCuestionario(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("operarAgenda");
  const turnoId = z.coerce.number().int().positive().parse(fd.get("turnoId"));
  if (modo("whatsapp") === "sin_configurar") return { error: mensajeSinConfigurar("whatsapp") };
  const n = await enviarAnamnesisPendientes(turnoId);
  revalidatePath("/agenda");
  return { error: n ? null : "No se envió: la cita ya tiene cuestionario, ya pasó o el paciente no tiene un celular válido." };
}

const Regla = z.object({
  id: z.coerce.number().int().positive().optional(),
  nombre: z.string().min(3, "nombre muy corto").max(80),
  palabras: z.string().min(2, "escribe al menos una palabra clave").max(500),
  respuesta: z.string().min(5, "respuesta muy corta").max(1500),
  categoria: z.enum(["general", "horarios", "ubicacion", "preparacion", "precios", "politicas"]).default("general"),
});

export async function guardarRegla(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("revisionChat");
  const parsed = Regla.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, ...d } = parsed.data;
  if (!faqPermitida(d.respuesta)) return { error: "Esa respuesta parece un consejo médico (dosis, tratamiento o diagnóstico). El asistente no puede darlo: deja que lo haga el profesional." };
  // Quien la guarda la valida: el asistente sólo usa respuestas con responsable y fecha.
  const valores = { ...d, validadaPor: u.id, validadaEn: new Date() };
  if (id) await db.update(waReglas).set(valores).where(eq(waReglas.id, id));
  else await db.insert(waReglas).values(valores);
  revalidatePath("/chat/faq");
  return { error: null };
}

export async function alternarRegla(fd: FormData) {
  await requerir("revisionChat");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;
  await db.update(waReglas).set({ activa: sql`not ${waReglas.activa}` }).where(eq(waReglas.id, id));
  revalidatePath("/chat/faq");
}

/* ───────────── Conexión por QR ───────────── */

async function conPuente(detalle: string, f: () => Promise<unknown>): Promise<ActionState> {
  const u = await requerir("configuracion");
  if (modo("whatsapp") !== "real" || proveedorWhatsapp() !== "qr") return { error: "La conexión por código QR no está configurada." };
  try {
    await f();
  } catch (e) {
    if (e instanceof ErrorServicio) return { error: e.message };
    throw e;
  }
  await auditar(u, "configuracion", { detalle });
  revalidatePath("/chat/conexion");
  return { error: null };
}

export async function conectarWhatsapp(): Promise<ActionState> {
  return conPuente("Pidió un código QR para conectar WhatsApp", iniciarSesion);
}

export async function desconectarWhatsapp(): Promise<ActionState> {
  return conPuente("Desvinculó el celular de WhatsApp", cerrarSesion);
}

export async function probarWhatsapp(_: ActionState, fd: FormData): Promise<ActionState> {
  const telefono = normalizarCelular(String(fd.get("telefono") ?? ""));
  if (!telefono) return { error: "Escribe un celular de 10 dígitos, o con + e indicativo si es de otro país." };
  return conPuente("Envió un mensaje de prueba de WhatsApp", () => enviarPorPuente({ telefono, texto: "Prueba de la agenda de la consulta: WhatsApp quedó conectado. Escribe «hola» para hablar con el asistente.", iniciado: true }));
}

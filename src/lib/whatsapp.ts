import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { waConversaciones, waMensajes, waReglas, pacientes, usuarios } = schema;

/** Con WHATSAPP_MODO=real y las credenciales de Meta se envía de verdad; si no, se registra como "simulado". */
export const waReal = () => process.env.WHATSAPP_MODO === "real" && !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_ID;

/** Envía un texto por la API oficial de WhatsApp (Meta). Devuelve el id del mensaje y su estado. */
export async function enviarTexto(telefono: string, texto: string): Promise<{ waId: string | null; estado: "simulado" | "enviado" | "fallido" }> {
  if (!waReal()) return { waId: null, estado: "simulado" };
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: telefono, type: "text", text: { body: texto } }),
    });
    if (!r.ok) return { waId: null, estado: "fallido" };
    const j = (await r.json()) as { messages?: { id: string }[] };
    return { waId: j.messages?.[0]?.id ?? null, estado: "enviado" };
  } catch {
    return { waId: null, estado: "fallido" };
  }
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function buscarPaciente(telefono: string) {
  const ultimos = telefono.slice(-10);
  const [p] = await db
    .select({ id: pacientes.id })
    .from(pacientes)
    .where(sql`right(regexp_replace(${pacientes.telefono}, '\D', '', 'g'), 10) = ${ultimos}`)
    .limit(1);
  return p?.id ?? null;
}

/** Guarda un mensaje del paciente y, si nadie lo atiende todavía, contesta con la regla que coincida. */
export async function registrarEntrante(m: { telefono: string; nombre?: string | null; texto: string; waId?: string | null }) {
  if (m.waId) {
    const [ya] = await db.select({ id: waMensajes.id }).from(waMensajes).where(eq(waMensajes.waId, m.waId));
    if (ya) return; // WhatsApp reintenta los avisos: no se duplica
  }
  const pacienteId = await buscarPaciente(m.telefono);
  const resumen = m.texto.slice(0, 160);
  const [conv] = await db
    .insert(waConversaciones)
    .values({ telefono: m.telefono, nombre: m.nombre ?? null, pacienteId, noLeidos: 1, ultimoTexto: resumen })
    .onConflictDoUpdate({
      target: waConversaciones.telefono,
      set: {
        nombre: m.nombre ? m.nombre : sql`${waConversaciones.nombre}`,
        pacienteId: pacienteId ?? sql`${waConversaciones.pacienteId}`,
        estado: "abierta",
        noLeidos: sql`${waConversaciones.noLeidos} + 1`,
        ultimoMensajeEn: new Date(),
        ultimoTexto: resumen,
      },
    })
    .returning();
  await db.insert(waMensajes).values({ conversacionId: conv.id, direccion: "entrante", origen: "paciente", texto: m.texto, waId: m.waId ?? null, estado: "recibido" });

  if (conv.asesoraId) return; // ya la atiende una persona
  const texto = sinTildes(m.texto);
  const reglas = await db.select().from(waReglas).where(eq(waReglas.activa, true)).orderBy(asc(waReglas.id));
  const regla = reglas.find((r) => r.palabras.split(",").some((p) => p.trim() && texto.includes(sinTildes(p.trim()))));
  if (!regla) return;
  const envio = await enviarTexto(conv.telefono, regla.respuesta);
  await db.insert(waMensajes).values({ conversacionId: conv.id, direccion: "saliente", origen: "bot", texto: regla.respuesta, waId: envio.waId, estado: envio.estado });
}

/** Una asesora responde. Queda registrado su nombre en cada mensaje y la conversación pasa a ser suya. */
export async function responderComoAsesora(conversacionId: number, usuarioId: number, texto: string) {
  const [conv] = await db.select().from(waConversaciones).where(eq(waConversaciones.id, conversacionId));
  if (!conv) return { error: "Conversación no encontrada." };
  const envio = await enviarTexto(conv.telefono, texto);
  if (envio.estado === "fallido") return { error: "WhatsApp no aceptó el mensaje. Intenta de nuevo en un momento." };
  await db.insert(waMensajes).values({ conversacionId, direccion: "saliente", origen: "asesora", usuarioId, texto, waId: envio.waId, estado: envio.estado });
  await db
    .update(waConversaciones)
    .set({ asesoraId: conv.asesoraId ?? usuarioId, noLeidos: 0, estado: "abierta", ultimoMensajeEn: new Date(), ultimoTexto: texto.slice(0, 160) })
    .where(eq(waConversaciones.id, conversacionId));
  return { error: null };
}

/* ───────────── Consultas ───────────── */

export async function listConversaciones(estado: "abierta" | "cerrada" = "abierta") {
  await connection();
  return db
    .select({ c: waConversaciones, asesora: usuarios.nombre, paciente: sql<string | null>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}` })
    .from(waConversaciones)
    .leftJoin(usuarios, eq(waConversaciones.asesoraId, usuarios.id))
    .leftJoin(pacientes, eq(waConversaciones.pacienteId, pacientes.id))
    .where(eq(waConversaciones.estado, estado))
    .orderBy(desc(waConversaciones.ultimoMensajeEn))
    .limit(100);
}

export async function getConversacion(id: number) {
  await connection();
  const [fila] = await db
    .select({ c: waConversaciones, asesora: usuarios.nombre, paciente: sql<string | null>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}` })
    .from(waConversaciones)
    .leftJoin(usuarios, eq(waConversaciones.asesoraId, usuarios.id))
    .leftJoin(pacientes, eq(waConversaciones.pacienteId, pacientes.id))
    .where(eq(waConversaciones.id, id));
  if (!fila) return null;
  const mensajes = await db
    .select({ m: waMensajes, autor: usuarios.nombre })
    .from(waMensajes)
    .leftJoin(usuarios, eq(waMensajes.usuarioId, usuarios.id))
    .where(eq(waMensajes.conversacionId, id))
    .orderBy(asc(waMensajes.fecha), asc(waMensajes.id));
  return { ...fila, mensajes };
}

/**
 * Resumen por asesora de los últimos `dias`: mensajes enviados, conversaciones atendidas y
 * tiempo medio de primera respuesta (desde que el paciente escribe hasta que una asesora contesta).
 */
export async function resumenAsesoras(dias = 30) {
  await connection();
  const desde = new Date(Date.now() - dias * 86_400_000);
  const filas = await db
    .select({ conv: waMensajes.conversacionId, origen: waMensajes.origen, usuarioId: waMensajes.usuarioId, autor: usuarios.nombre, fecha: waMensajes.fecha })
    .from(waMensajes)
    .leftJoin(usuarios, eq(waMensajes.usuarioId, usuarios.id))
    .where(gte(waMensajes.fecha, desde))
    .orderBy(asc(waMensajes.conversacionId), asc(waMensajes.fecha), asc(waMensajes.id));

  type Acum = { nombre: string; mensajes: number; conversaciones: Set<number>; esperas: number[] };
  const porAsesora = new Map<number, Acum>();
  let pendiente: { conv: number; desde: Date } | null = null;
  for (const f of filas) {
    if (f.origen === "paciente") {
      if (!pendiente || pendiente.conv !== f.conv) pendiente = { conv: f.conv, desde: f.fecha };
    } else if (f.origen === "asesora" && f.usuarioId) {
      const a = porAsesora.get(f.usuarioId) ?? { nombre: f.autor ?? "—", mensajes: 0, conversaciones: new Set<number>(), esperas: [] };
      a.mensajes++;
      a.conversaciones.add(f.conv);
      if (pendiente && pendiente.conv === f.conv) a.esperas.push((f.fecha.getTime() - pendiente.desde.getTime()) / 60_000);
      porAsesora.set(f.usuarioId, a);
      pendiente = null;
    }
  }
  return [...porAsesora.entries()]
    .map(([id, a]) => ({
      id,
      nombre: a.nombre,
      mensajes: a.mensajes,
      conversaciones: a.conversaciones.size,
      esperaMediaMin: a.esperas.length ? a.esperas.reduce((x, y) => x + y, 0) / a.esperas.length : null,
    }))
    .sort((x, y) => y.mensajes - x.mensajes);
}

/** Conversaciones donde el último mensaje es del paciente y lleva más de `minutos` sin respuesta. */
export async function sinResponder(minutos = 30) {
  await connection();
  const limite = new Date(Date.now() - minutos * 60_000);
  return db
    .select({ id: waConversaciones.id, telefono: waConversaciones.telefono, nombre: waConversaciones.nombre, desde: waConversaciones.ultimoMensajeEn })
    .from(waConversaciones)
    .where(and(eq(waConversaciones.estado, "abierta"), sql`${waConversaciones.noLeidos} > 0`, sql`${waConversaciones.ultimoMensajeEn} < ${limite}`))
    .orderBy(asc(waConversaciones.ultimoMensajeEn));
}

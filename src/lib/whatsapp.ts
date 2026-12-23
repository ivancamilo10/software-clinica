import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, gt, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { leerDocumento } from "./almacen";
import { ErrorServicio, exigirServicio, mensajeSinConfigurar, modo, proveedorWhatsapp } from "./modos";
import { enviarPorPuente } from "./puente";
import { registrarUso } from "./uso";

const { waConversaciones, waMensajes, waEventos, pacientes, usuarios, documentos } = schema;

type ModuloUso = "whatsapp" | "consentimientos" | "facturacion" | "recordatorios";
type Resultado = { waId: string | null; estado: "simulado" | "enviado" };

const graph = (ruta: string) => `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || "v23.0"}/${process.env.WHATSAPP_PHONE_ID}/${ruta}`;

async function llamarMeta(ruta: string, cuerpo: BodyInit, json = true) {
  let r: Response;
  try {
    r = await fetch(graph(ruta), { method: "POST", headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, ...(json ? { "Content-Type": "application/json" } : {}) }, body: cuerpo, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ErrorServicio("No hubo conexión con WhatsApp. Se reintentará.", true);
  }
  const j = (await r.json().catch(() => ({}))) as { id?: string; messages?: { id: string }[]; error?: { code?: number; message?: string } };
  if (r.ok) return j;
  const codigo = j.error?.code;
  console.error(`WhatsApp ${ruta}: HTTP ${r.status}, código ${codigo ?? "—"}`);
  if (r.status === 401 || codigo === 190) throw new ErrorServicio("WhatsApp rechazó el acceso: el token venció o no es válido (WHATSAPP_TOKEN).");
  if (codigo === 131047) throw new ErrorServicio("Pasaron más de 24 horas desde el último mensaje del paciente: WhatsApp sólo permite una plantilla aprobada.");
  if (codigo === 131026) throw new ErrorServicio("Ese número no tiene WhatsApp o no puede recibir el mensaje.");
  if (r.status === 429 || r.status >= 500) throw new ErrorServicio("WhatsApp está saturado o no disponible. Se reintentará.", true);
  throw new ErrorServicio(`WhatsApp no aceptó el mensaje${codigo ? ` (código ${codigo})` : ""}.`);
}

/** Meta sólo deja escribir texto libre dentro de las 24 h siguientes al último mensaje del paciente. */
async function ventanaAbierta(telefono: string) {
  const [m] = await db
    .select({ id: waMensajes.id })
    .from(waMensajes)
    .innerJoin(waConversaciones, eq(waMensajes.conversacionId, waConversaciones.id))
    .where(and(eq(waConversaciones.telefono, telefono), eq(waMensajes.direccion, "entrante"), gt(waMensajes.fecha, new Date(Date.now() - 24 * 3_600_000))))
    .limit(1);
  return !!m;
}

/** Entrega un mensaje (y un PDF, si se indica) al proveedor. Lanza ErrorServicio con el motivo si no sale. */
async function entregar(o: { telefono: string; texto: string; documentoId?: number | null; modulo: ModuloUso; pacienteId?: number | null; conversacionId?: number | null; usuarioId?: number | null }): Promise<Resultado> {
  const uso = { servicio: "whatsapp" as const, modulo: o.modulo, pacienteId: o.pacienteId, conversacionId: o.conversacionId, usuarioId: o.usuarioId };
  if (exigirServicio("whatsapp") === "sandbox") {
    await registrarUso({ ...uso, operacion: o.documentoId ? "documento" : "mensaje", simulado: true });
    return { waId: null, estado: "simulado" };
  }
  if (proveedorWhatsapp() === "qr") {
    const d = o.documentoId ? await leerDocumento(o.documentoId) : null;
    if (o.documentoId && !d) throw new ErrorServicio("El documento ya no existe.");
    const waId = await enviarPorPuente({ telefono: o.telefono, texto: o.texto, documento: d, iniciado: !(await ventanaAbierta(o.telefono)) });
    await registrarUso({ ...uso, operacion: d ? "documento" : "mensaje", simulado: false });
    return { waId, estado: "enviado" };
  }
  const base = { messaging_product: "whatsapp", to: o.telefono };
  let media: { id?: string; filename: string } | null = null;
  if (o.documentoId) {
    const d = await leerDocumento(o.documentoId);
    if (!d) throw new ErrorServicio("El documento ya no existe.");
    // El archivo se sube a WhatsApp: nunca se publica un enlace abierto al PDF.
    const fd = new FormData();
    fd.append("messaging_product", "whatsapp");
    fd.append("file", new Blob([new Uint8Array(d.datos)], { type: d.mime }), d.nombre);
    media = { id: (await llamarMeta("media", fd, false)).id, filename: d.nombre };
  }
  const abierta = await ventanaAbierta(o.telefono);
  let cuerpo: object;
  if (abierta) cuerpo = media ? { ...base, type: "document", document: { id: media.id, filename: media.filename, caption: o.texto } } : { ...base, type: "text", text: { body: o.texto, preview_url: false } };
  else {
    const plantilla = media ? process.env.WHATSAPP_PLANTILLA_DOCUMENTO : process.env.WHATSAPP_PLANTILLA_AVISO;
    if (!plantilla) throw new ErrorServicio(`El paciente no ha escrito en 24 horas y falta la plantilla aprobada por Meta (${media ? "WHATSAPP_PLANTILLA_DOCUMENTO" : "WHATSAPP_PLANTILLA_AVISO"}).`);
    const components = [
      ...(media ? [{ type: "header", parameters: [{ type: "document", document: { id: media.id, filename: media.filename } }] }] : []),
      { type: "body", parameters: [{ type: "text", text: o.texto.replace(/\s*\n+\s*/g, " · ").replace(/ {2,}/g, " ").slice(0, 1000) }] }, // las plantillas no admiten saltos de línea
    ];
    cuerpo = { ...base, type: "template", template: { name: plantilla, language: { code: process.env.WHATSAPP_PLANTILLA_IDIOMA || "es_CO" }, components } };
  }
  const j = await llamarMeta("messages", JSON.stringify(cuerpo));
  await registrarUso({ ...uso, operacion: media ? "documento" : abierta ? "mensaje" : "plantilla", plantilla: !abierta, simulado: false });
  return { waId: j.messages?.[0]?.id ?? null, estado: "enviado" };
}

export async function buscarPacientePorTelefono(telefono: string) {
  const ultimos = telefono.slice(-10);
  const coincide = (col: typeof pacientes.telefono | typeof pacientes.telefonoWhatsapp) => sql`right(regexp_replace(coalesce(${col}, ''), '\\D', '', 'g'), 10) = ${ultimos}`;
  const lista = await db.select({ id: pacientes.id }).from(pacientes).where(or(coincide(pacientes.telefonoWhatsapp), coincide(pacientes.telefono))).limit(2);
  return lista.length === 1 ? lista[0].id : null; // un celular compartido por dos pacientes no identifica a ninguno
}

export const registrarEvento = (conversacionId: number, tipo: string, o: { turnoId?: number; usuarioId?: number; detalle?: string } = {}) => db.insert(waEventos).values({ conversacionId, tipo, ...o });

/** Guarda un mensaje del paciente. Devuelve la conversación, o null si WhatsApp repitió un aviso que ya se había procesado. */
export async function registrarEntrante(m: { telefono: string; nombre?: string | null; texto: string; waId?: string | null; simulada?: boolean }) {
  const pacienteId = await buscarPacientePorTelefono(m.telefono);
  const resumen = m.texto.slice(0, 160);
  return db.transaction(async (tx) => {
    const [previa] = await tx.select().from(waConversaciones).where(eq(waConversaciones.telefono, m.telefono)).for("update");
    const nueva = !previa || previa.estado === "cerrada";
    const [conv] = previa
      ? await tx
          .update(waConversaciones)
          .set({
            nombre: m.nombre || previa.nombre,
            pacienteId: pacienteId ?? previa.pacienteId,
            // Una conversación cerrada que revive empieza de nuevo con el asistente.
            ...(nueva && { estado: "abierta", modo: "bot", contexto: null, asesoraId: null, prioridad: "normal", motivoEscalamiento: null, resumenEscalamiento: null, escaladaEn: null, inicioEn: new Date() }),
          })
          .where(eq(waConversaciones.id, previa.id))
          .returning()
      : await tx.insert(waConversaciones).values({ telefono: m.telefono, nombre: m.nombre ?? null, pacienteId, simulada: m.simulada ?? false }).returning();
    const [msj] = await tx
      .insert(waMensajes)
      .values({ conversacionId: conv.id, direccion: "entrante", origen: "paciente", texto: m.texto, waId: m.waId ?? null, estado: "recibido" })
      .onConflictDoNothing()
      .returning({ id: waMensajes.id });
    if (!msj) return null; // WhatsApp reintenta los avisos: no se duplica
    await tx.update(waConversaciones).set({ noLeidos: sql`${waConversaciones.noLeidos} + 1`, ultimoMensajeEn: new Date(), ultimoTexto: resumen }).where(eq(waConversaciones.id, conv.id));
    if (nueva) await tx.insert(waEventos).values({ conversacionId: conv.id, tipo: "inicio" });
    return conv;
  });
}

/** Mensaje saliente dentro de una conversación. Si no se pudo entregar queda registrado como fallido, con el motivo. */
export async function enviarEnConversacion(conv: { id: number; telefono: string; pacienteId: number | null }, m: { texto: string; origen: "bot" | "asesora" | "sistema"; usuarioId?: number; intencion?: string; documentoId?: number | null; modulo?: ModuloUso }) {
  let r: Resultado | null = null;
  let error: ErrorServicio | null = null;
  try {
    r = await entregar({ telefono: conv.telefono, texto: m.texto, documentoId: m.documentoId, modulo: m.modulo ?? "whatsapp", pacienteId: conv.pacienteId, conversacionId: conv.id, usuarioId: m.usuarioId });
  } catch (e) {
    if (!(e instanceof ErrorServicio)) throw e;
    error = e;
  }
  await db.insert(waMensajes).values({
    conversacionId: conv.id,
    direccion: "saliente",
    origen: m.origen,
    usuarioId: m.usuarioId ?? null,
    texto: m.texto,
    waId: r?.waId ?? null,
    estado: r?.estado ?? "fallido",
    error: error?.message.slice(0, 300) ?? null,
    documentoId: m.documentoId ?? null,
    intencion: m.intencion ?? null,
  });
  if (!error) await db.update(waConversaciones).set({ ultimoMensajeEn: new Date(), ultimoTexto: m.texto.slice(0, 160) }).where(eq(waConversaciones.id, conv.id));
  return { error };
}

/** Aviso que inicia la consulta (recordatorio, consentimiento, factura). Queda en el historial del chat del paciente. */
export async function enviarAPaciente(o: { telefono: string; pacienteId: number | null; texto: string; documentoId?: number | null; modulo: ModuloUso }) {
  if (modo("whatsapp") === "sin_configurar") throw new ErrorServicio(mensajeSinConfigurar("whatsapp"));
  const [conv] = await db
    .insert(waConversaciones)
    .values({ telefono: o.telefono, pacienteId: o.pacienteId, estado: "cerrada" }) // no abre un caso: si el paciente responde, se abre solo
    .onConflictDoUpdate({ target: waConversaciones.telefono, set: { pacienteId: sql`coalesce(${waConversaciones.pacienteId}, ${o.pacienteId})` } })
    .returning();
  const { error } = await enviarEnConversacion(conv, { texto: o.texto, origen: "sistema", documentoId: o.documentoId, modulo: o.modulo });
  if (error) throw error;
  return conv;
}

/** Una asesora responde. Queda su nombre en cada mensaje, la conversación pasa a ser suya y el asistente se calla. */
export async function responderComoAsesora(conversacionId: number, usuarioId: number, texto: string) {
  const [conv] = await db.select().from(waConversaciones).where(eq(waConversaciones.id, conversacionId));
  if (!conv) return { error: "Conversación no encontrada." };
  const { error } = await enviarEnConversacion(conv, { texto, origen: "asesora", usuarioId });
  if (error) return { error: error.message };
  if (conv.modo !== "humano") await registrarEvento(conversacionId, "tomada", { usuarioId });
  await db.update(waConversaciones).set({ asesoraId: conv.asesoraId ?? usuarioId, modo: "humano", contexto: null, noLeidos: 0, estado: "abierta" }).where(eq(waConversaciones.id, conversacionId));
  return { error: null };
}

/** Con la conexión por QR, el equipo también puede contestar desde el celular. Vale como una asesora que toma la conversación. */
export async function registrarDesdeCelular(m: { telefono: string; texto: string; waId: string }) {
  const pacienteId = await buscarPacientePorTelefono(m.telefono);
  await db.transaction(async (tx) => {
    const [conv] = await tx
      .insert(waConversaciones)
      .values({ telefono: m.telefono, pacienteId })
      .onConflictDoUpdate({ target: waConversaciones.telefono, set: { pacienteId: sql`coalesce(${waConversaciones.pacienteId}, ${pacienteId})` } })
      .returning();
    const [msj] = await tx.insert(waMensajes).values({ conversacionId: conv.id, direccion: "saliente", origen: "asesora", texto: m.texto, waId: m.waId, estado: "enviado" }).onConflictDoNothing().returning({ id: waMensajes.id });
    if (!msj) return;
    await tx.update(waConversaciones).set({ estado: "abierta", modo: "humano", contexto: null, noLeidos: 0, ultimoMensajeEn: new Date(), ultimoTexto: m.texto.slice(0, 160) }).where(eq(waConversaciones.id, conv.id));
    if (conv.modo !== "humano") await tx.insert(waEventos).values({ conversacionId: conv.id, tipo: "tomada", detalle: "Desde el celular" });
  });
}

/** Aviso de entrega de WhatsApp: enviado → entregado → leído, o fallido. */
export async function actualizarEntrega(waId: string, estado: string) {
  const nuevo = { sent: "enviado", delivered: "entregado", read: "leido", failed: "fallido" }[estado];
  if (nuevo) await db.update(waMensajes).set({ estado: nuevo }).where(and(eq(waMensajes.waId, waId), sql`${waMensajes.estado} <> 'leido'`));
}

/* ───────────── Consultas ───────────── */

export type FiltroChat = "espera" | "humano" | "bot" | "cerrada" | "todas";

export async function listConversaciones(filtro: FiltroChat = "todas", q?: string, pagina = 1) {
  await connection();
  const c = waConversaciones;
  return db
    .select({ c: waConversaciones, asesora: usuarios.nombre, paciente: sql<string | null>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}` })
    .from(waConversaciones)
    .leftJoin(usuarios, eq(waConversaciones.asesoraId, usuarios.id))
    .leftJoin(pacientes, eq(waConversaciones.pacienteId, pacientes.id))
    .where(
      and(
        filtro === "cerrada" ? eq(c.estado, "cerrada") : eq(c.estado, "abierta"),
        filtro === "espera" || filtro === "humano" || filtro === "bot" ? eq(c.modo, filtro) : undefined,
        q ? or(ilike(c.nombre, `%${q}%`), ilike(c.telefono, `%${q}%`), ilike(pacientes.nombres, `%${q}%`), ilike(pacientes.apellidos, `%${q}%`)) : undefined,
      ),
    )
    // Primero quien espera a una persona, y dentro de eso lo urgente.
    .orderBy(sql`case ${c.modo} when 'espera' then 0 when 'humano' then 1 else 2 end`, sql`case ${c.prioridad} when 'urgente' then 0 when 'alta' then 1 else 2 end`, desc(c.ultimoMensajeEn))
    .limit(40)
    .offset((pagina - 1) * 40);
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
    .select({ m: waMensajes, autor: usuarios.nombre, documento: documentos.nombre })
    .from(waMensajes)
    .leftJoin(documentos, eq(waMensajes.documentoId, documentos.id))
    .leftJoin(usuarios, eq(waMensajes.usuarioId, usuarios.id))
    .where(eq(waMensajes.conversacionId, id))
    .orderBy(asc(waMensajes.fecha), asc(waMensajes.id));
  return { ...fila, mensajes };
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

export async function contarChats() {
  await connection();
  const c = waConversaciones;
  const [r] = await db
    .select({
      espera: sql<number>`count(*) filter (where ${c.estado} = 'abierta' and ${c.modo} = 'espera')::int`,
      humano: sql<number>`count(*) filter (where ${c.estado} = 'abierta' and ${c.modo} = 'humano')::int`,
      bot: sql<number>`count(*) filter (where ${c.estado} = 'abierta' and ${c.modo} = 'bot')::int`,
    })
    .from(c);
  return r;
}

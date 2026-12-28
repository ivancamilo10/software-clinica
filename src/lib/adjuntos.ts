import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { guardarDocumento } from "./almacen";
import { atender, escalar } from "./asistente";
import { entenderPaciente } from "./asistente-ortografia";
import { exigirCupo, transcribir } from "./ia";
import { ErrorServicio, exigirServicio, proveedorWhatsapp } from "./modos";
import { descargarDelPuente } from "./puente";
import { enviarEnConversacion } from "./whatsapp";

const { waConversaciones, waMensajes } = schema;

/** Nota de voz, foto o documento que mandó el paciente. `id` es el del archivo en WhatsApp, no el del mensaje. */
export type Adjunto = { tipo: string; id?: string; leyenda?: string; mime?: string };

const EXTENSION: Record<string, string> = { "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/amr": "amr", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MAXIMO = 4 * 1024 * 1024; // lo que después se puede entregar desde /documentos en cualquier alojamiento
const NOMBRE: Record<string, string> = { audio: "Nota de voz", image: "Foto", document: "Documento", video: "Video", location: "Ubicación", contacts: "Contacto" };

/** Texto con el que el mensaje aparece en el chat mientras se descarga el archivo. */
export const textoAdjunto = (a: Adjunto) => [NOMBRE[a.tipo] ?? "Archivo", a.leyenda].filter(Boolean).join(": ");

async function descargar(id: string, tipo?: string): Promise<{ datos: Uint8Array; mime: string }> {
  if (exigirServicio("whatsapp") === "sandbox") {
    const mime = id.startsWith("audio") ? "audio/ogg" : id.startsWith("pdf") ? "application/pdf" : "image/png";
    return { datos: new TextEncoder().encode(`archivo simulado ${id}`), mime };
  }
  if (proveedorWhatsapp() === "qr") {
    const d = await descargarDelPuente(id, MAXIMO);
    if (d.datos.byteLength > MAXIMO) throw new ErrorServicio("El archivo pesa más de 4 MB.");
    return { datos: d.datos, mime: tipo || d.mime };
  }
  const h = { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` };
  const senal = () => AbortSignal.timeout(20_000);
  const meta = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || "v23.0"}/${encodeURIComponent(id)}`, { headers: h, signal: senal() });
  const d = (await meta.json().catch(() => ({}))) as { url?: string; mime_type?: string; file_size?: number };
  if (!meta.ok || !d.url) throw new ErrorServicio("WhatsApp no entregó el archivo.");
  // El token sólo viaja a los servidores de Meta.
  const u = new URL(d.url);
  if (u.protocol !== "https:" || !/(^|\.)(fbsbx\.com|facebook\.com|whatsapp\.net)$/.test(u.hostname)) throw new ErrorServicio("WhatsApp devolvió una dirección de descarga inesperada.");
  if ((d.file_size ?? 0) > MAXIMO) throw new ErrorServicio("El archivo pesa más de 4 MB.");
  const r = await fetch(u, { headers: h, signal: senal() });
  if (!r.ok) throw new ErrorServicio("WhatsApp no entregó el archivo.");
  const datos = new Uint8Array(await r.arrayBuffer());
  if (datos.byteLength > MAXIMO) throw new ErrorServicio("El archivo pesa más de 4 MB.");
  return { datos, mime: (d.mime_type ?? "").split(";")[0].trim().toLowerCase() };
}

/**
 * Guarda el archivo junto al mensaje y decide qué sigue. La nota de voz se transcribe y el asistente la atiende como texto.
 * Lo demás lo mira una persona: ninguna foto se interpreta ni se diagnostica automáticamente.
 */
export async function procesarAdjunto(conversacionId: number, waId: string, a: Adjunto) {
  const [msj] = await db.select({ id: waMensajes.id }).from(waMensajes).where(eq(waMensajes.waId, waId));
  const [conv] = await db.select().from(waConversaciones).where(eq(waConversaciones.id, conversacionId));
  if (!msj || !conv) return;
  let audio: File | null = null;
  try {
    if (a.id && ["audio", "image", "document"].includes(a.tipo)) {
      const { datos, mime } = await descargar(a.id, a.mime);
      const ext = EXTENSION[mime];
      if (!ext) throw new ErrorServicio("Formato de archivo no admitido.");
      const nombre = `${NOMBRE[a.tipo]}.${ext}`;
      const documentoId = await guardarDocumento({ tipo: "adjunto_chat", nombre, mime, datos, pacienteId: conv.pacienteId, referenciaId: conv.id });
      await db.update(waMensajes).set({ documentoId }).where(eq(waMensajes.id, msj.id));
      if (a.tipo === "audio") audio = new File([new Uint8Array(datos)], `nota.${ext}`, { type: mime });
    }
  } catch (e) {
    console.error("Adjunto de WhatsApp:", e instanceof ErrorServicio ? e.message : e);
    await db.update(waMensajes).set({ error: "No se pudo guardar el archivo." }).where(eq(waMensajes.id, msj.id));
  }

  if (a.tipo === "audio") {
    let dicho = "";
    try {
      if (audio) {
        await exigirCupo();
        // WhatsApp no dice cuánto dura: se estima por el peso (voz a unos 16 kbps) para llevar el consumo.
        dicho = (await transcribir(audio, Math.max(1, Math.round(audio.size / 2000)), { conversacionId: conv.id, pacienteId: conv.pacienteId }, "whatsapp")).slice(0, 4000);
      }
    } catch (e) {
      console.error("Nota de voz:", e instanceof ErrorServicio ? e.message : e);
    }
    if (dicho) {
      await db.update(waMensajes).set({ transcripcion: dicho }).where(eq(waMensajes.id, msj.id));
      await db.update(waConversaciones).set({ ultimoTexto: `Nota de voz: ${dicho}`.slice(0, 160) }).where(eq(waConversaciones.id, conv.id));
      return atender(conv.id, dicho);
    }
    if (conv.modo === "bot") await enviarEnConversacion(conv, { origen: "bot", intencion: "otra", texto: "🎙️ No logré transcribir tu nota de voz. ¿Podrías escribirme tu consulta? Si prefieres hablar con una persona, escribe *asesora*." });
    return;
  }

  // Con una persona al frente, el asistente no interviene. Una urgencia escrita junto a la foto sigue su camino normal.
  if (conv.modo !== "bot") return;
  if (a.leyenda && entenderPaciente(a.leyenda).intencion === "urgencia") return atender(conv.id, a.leyenda);
  await escalar(conv, `Envió: ${(NOMBRE[a.tipo] ?? "archivo").toLowerCase()}`, "normal");
  await enviarEnConversacion(conv, { origen: "bot", intencion: "humano", texto: "📎 Recibí tu archivo y ya lo compartí con una asesora para que lo revise.\n\n🩺 Por este medio no podemos dar diagnósticos; eso debe valorarlo la doctora en consulta.\n\n🆘 Si tienes dificultad para respirar, hinchazón en la cara o un sangrado que no para, ve a urgencias o llama al *123*." });
}

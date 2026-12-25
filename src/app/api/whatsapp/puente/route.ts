/** Avisos del puente de WhatsApp (conexión por QR), firmados con HMAC-SHA512. Sin firma válida no se guarda nada. */
import { after } from "next/server";
import { procesarAdjunto, textoAdjunto, type Adjunto } from "@/lib/adjuntos";
import { atender } from "@/lib/asistente";
import { claveMensaje, firmaValida, telefonoDe } from "@/lib/puente";
import { admitido } from "@/lib/telefono";
import { actualizarEntrega, registrarDesdeCelular, registrarEntrante } from "@/lib/whatsapp";

type Aviso = {
  event?: string;
  payload?: {
    id?: string;
    timestamp?: number;
    fromMe?: boolean;
    source?: string;
    body?: string | null;
    hasMedia?: boolean;
    media?: { url?: string; mimetype?: string } | null;
    location?: object | null;
    vCards?: string[] | null;
    ack?: number;
    _data?: { Info?: { PushName?: string; SenderAlt?: string; RecipientAlt?: string } };
  };
};
const ENTREGA: Record<number, string> = { [-1]: "failed", 1: "sent", 2: "delivered", 3: "read", 4: "read" };

function adjuntoDe(p: NonNullable<Aviso["payload"]>): Adjunto | null {
  const leyenda = p.body?.slice(0, 1000) || undefined;
  if (p.hasMedia || p.media) {
    const mime = (p.media?.mimetype ?? "").split(";")[0].toLowerCase();
    if (mime === "image/webp" && !leyenda) return null; // sticker
    const familia = mime.split("/")[0];
    let id: string | undefined;
    try {
      id = p.media?.url ? new URL(p.media.url).pathname : undefined;
    } catch {
      /* sin dirección: queda el mensaje sin archivo */
    }
    return { tipo: ["audio", "image", "video"].includes(familia) ? familia : "document", id, leyenda, mime };
  }
  if (p.location) return { tipo: "location" };
  if (p.vCards?.length) return { tipo: "contacts" };
  return null;
}

export async function POST(req: Request) {
  const cuerpo = await req.text();
  if (!firmaValida(cuerpo, req.headers.get("x-webhook-hmac") ?? "")) return new Response("Firma inválida", { status: 401 });
  let a: Aviso;
  try {
    a = JSON.parse(cuerpo);
  } catch {
    return new Response("Cuerpo inválido", { status: 400 });
  }
  const p = a.payload;
  const listo = () => new Response("ok");
  if (!p?.id) return listo();
  const waId = claveMensaje(p.id);

  if (a.event === "message.ack") {
    if (p.fromMe && ENTREGA[p.ack ?? 0]) await actualizarEntrega(waId, ENTREGA[p.ack!]);
    return listo();
  }
  const chat = p.id.split("_")[1] ?? "";
  if (a.event !== "message.any" || !/@(c\.us|s\.whatsapp\.net|lid)$/.test(chat)) return listo(); // grupos, estados y canales no
  // Al vincular, WhatsApp puede reenviar mensajes viejos: no se contestan.
  if (p.timestamp && Date.now() / 1000 - p.timestamp > 86_400) return listo();

  const adjunto = adjuntoDe(p);
  const texto = p.body?.trim().slice(0, 4000);
  if (!adjunto && !texto) return listo();
  const telefono = await telefonoDe(chat, p.fromMe ? p._data?.Info?.RecipientAlt : p._data?.Info?.SenderAlt);
  if (!admitido(telefono)) return listo();

  if (p.fromMe) {
    // Alguien del equipo contestó desde el celular: queda en el historial y el asistente se calla.
    if (p.source === "app") await registrarDesdeCelular({ telefono, waId, texto: adjunto ? textoAdjunto(adjunto) : texto! });
    return listo();
  }
  const conv = await registrarEntrante({ telefono, nombre: p._data?.Info?.PushName?.slice(0, 120) ?? null, texto: adjunto ? textoAdjunto(adjunto) : texto!, waId });
  if (conv) after(() => (adjunto ? procesarAdjunto(conv.id, waId, adjunto) : atender(conv.id, texto!)));
  return listo();
}

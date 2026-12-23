/**
 * Webhook de la API oficial de WhatsApp (Meta). GET: verificación al configurarlo. POST: mensajes entrantes,
 * firmados con X-Hub-Signature-256 (HMAC-SHA256 del cuerpo con el secreto de la app). Sin firma válida no se guarda nada.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { procesarAdjunto, textoAdjunto, type Adjunto } from "@/lib/adjuntos";
import { atender } from "@/lib/asistente";
import { actualizarEntrega, registrarEntrante } from "@/lib/whatsapp";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  return new Response("No autorizado", { status: 403 });
}

type Archivo = { id?: string; caption?: string };
type Carga = {
  entry?: { changes?: { value?: { contacts?: { wa_id: string; profile?: { name?: string } }[]; messages?: { id: string; from: string; type: string; text?: { body: string }; audio?: Archivo; image?: Archivo; document?: Archivo; video?: Archivo; button?: { text: string }; interactive?: { button_reply?: { title: string }; list_reply?: { title: string } } }[]; statuses?: { id: string; status: string }[] } }[] }[];
};

export async function POST(req: Request) {
  const secreto = process.env.WHATSAPP_APP_SECRET;
  const cuerpo = await req.text();
  const firma = req.headers.get("x-hub-signature-256") ?? "";
  const esperada = `sha256=${createHmac("sha256", secreto ?? "").update(cuerpo).digest("hex")}`;
  const ok = !!secreto && firma.length === esperada.length && timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
  if (!ok) return new Response("Firma inválida", { status: 401 });

  let carga: Carga;
  try {
    carga = JSON.parse(cuerpo);
  } catch {
    return new Response("Cuerpo inválido", { status: 400 });
  }
  for (const e of carga.entry ?? []) {
    for (const c of e.changes ?? []) {
      const nombres = new Map((c.value?.contacts ?? []).map((x) => [x.wa_id, x.profile?.name]));
      for (const s of c.value?.statuses ?? []) await actualizarEntrega(s.id, s.status);
      for (const m of c.value?.messages ?? []) {
        const texto = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
        if (!texto && ["reaction", "sticker", "system"].includes(m.type)) continue; // un «me gusta» no pide respuesta
        const archivo = m.audio ?? m.image ?? m.document ?? m.video;
        const adjunto: Adjunto | null = texto ? null : { tipo: m.type, id: archivo?.id, leyenda: archivo?.caption?.slice(0, 1000) };
        const conv = await registrarEntrante({ telefono: m.from, nombre: nombres.get(m.from) ?? null, texto: adjunto ? textoAdjunto(adjunto) : texto!.slice(0, 4000), waId: m.id });
        // Se responde a Meta de inmediato (reintenta si tarda) y el asistente contesta después.
        if (conv) after(() => (adjunto ? procesarAdjunto(conv.id, m.id, adjunto) : atender(conv.id, texto!.slice(0, 4000))));
      }
    }
  }
  return new Response("ok", { status: 200 }); // WhatsApp reintenta si no recibe 200
}

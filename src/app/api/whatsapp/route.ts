/**
 * Webhook de la API oficial de WhatsApp (Meta). GET: verificación al configurarlo. POST: mensajes entrantes,
 * firmados con X-Hub-Signature-256 (HMAC-SHA256 del cuerpo con el secreto de la app). Sin firma válida no se guarda nada.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { registrarEntrante } from "@/lib/whatsapp";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  return new Response("No autorizado", { status: 403 });
}

type Carga = {
  entry?: { changes?: { value?: { contacts?: { wa_id: string; profile?: { name?: string } }[]; messages?: { id: string; from: string; type: string; text?: { body: string } }[] } }[] }[];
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
      for (const m of c.value?.messages ?? []) {
        const texto = m.type === "text" ? m.text?.body : `[${m.type}] — el paciente envió un archivo; ábrelo en WhatsApp.`;
        if (!texto) continue;
        await registrarEntrante({ telefono: m.from, nombre: nombres.get(m.from) ?? null, texto: texto.slice(0, 4000), waId: m.id });
      }
    }
  }
  return new Response("ok", { status: 200 }); // WhatsApp reintenta si no recibe 200
}

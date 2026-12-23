import "server-only";
import { ErrorServicio, exigirServicio } from "./modos";

export type Correo = { para: string[]; asunto: string; texto: string; html?: string; adjuntos?: { nombre: string; datos: Uint8Array }[]; clave?: string };

/** Envía por Resend. Sin credenciales lanza el motivo; en modo de prueba no sale nada y lo dice (`simulado`). */
export async function enviarCorreo(c: Correo): Promise<{ simulado: boolean }> {
  if (exigirServicio("correo") === "sandbox") return { simulado: true };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    // La clave de idempotencia evita un segundo correo si se reintenta una petición que sí había llegado.
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", ...(c.clave && { "Idempotency-Key": c.clave }) },
    body: JSON.stringify({
      from: process.env.CORREO_REMITENTE,
      to: c.para,
      subject: c.asunto,
      text: c.texto,
      ...(c.html && { html: c.html }),
      ...(c.adjuntos && { attachments: c.adjuntos.map((a) => ({ filename: a.nombre, content: Buffer.from(a.datos).toString("base64") })) }),
    }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!r?.ok) throw new ErrorServicio(`El proveedor de correo no aceptó el mensaje${r ? ` (${r.status})` : ""}.`, true);
  return { simulado: false };
}

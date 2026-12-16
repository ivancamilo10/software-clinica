/**
 * Disparador periódico de recordatorios. La tarea programada de Netlify (netlify/functions/recordatorios.mts, cada 15 min)
 * lo llama con "Authorization: Bearer <CRON_SECRET>". Sin el secreto correcto no hace nada.
 */
import { timingSafeEqual } from "node:crypto";
import { procesarPendientes } from "@/lib/recordatorios";

export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  const recibido = req.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  const ok = !!secreto && recibido.length === esperado.length && timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
  if (!ok) return new Response("No autorizado", { status: 401 });
  const r = await procesarPendientes({ limite: 100 });
  return Response.json(r);
}

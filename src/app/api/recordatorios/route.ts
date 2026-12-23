/**
 * Tarea programada (cada 10–15 min): recordatorios, cola de envíos, cuestionarios previos, evaluación de chats y resúmenes.
 * Un programador externo (cron del servidor, Amazon EventBridge, n8n, GitHub Actions…) lo llama con "Authorization: Bearer <CRON_SECRET>". Sin el secreto correcto no hace nada.
 */
import { timingSafeEqual } from "node:crypto";
import { procesarPendientes } from "@/lib/recordatorios";
import { procesarCola } from "@/lib/cola";
import { enviarAnamnesisPendientes } from "@/lib/asistente";
import { analizarConversaciones, resumenesAutomaticos } from "@/lib/calidad";

export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  const recibido = req.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  const ok = !!secreto && recibido.length === esperado.length && timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
  if (!ok) return new Response("No autorizado", { status: 401 });
  // Cada tarea va por separado: si una falla, las demás corren igual.
  const tarea = async <T>(nombre: string, f: () => Promise<T>) => {
    try {
      return await f();
    } catch (e) {
      console.error(`Tarea ${nombre}:`, e);
      return "error" as const;
    }
  };
  return Response.json({
    recordatorios: await tarea("recordatorios", () => procesarPendientes({ limite: 100 })),
    cola: await tarea("cola", () => procesarCola({ limite: 50 })),
    cuestionarios: await tarea("cuestionarios", () => enviarAnamnesisPendientes()),
    calidad: await tarea("calidad", () => analizarConversaciones()),
    resumenes: (await tarea("resumenes", () => resumenesAutomaticos())) ?? "ok",
  });
}

/**
 * Tarea programada (cada 10–15 min): recordatorios, cola de envíos, cuestionarios previos, evaluación de chats y resúmenes.
 * Un programador externo (cron del servidor, Amazon EventBridge, n8n, GitHub Actions…) lo llama con "Authorization: Bearer <CRON_SECRET>". Sin el secreto correcto no hace nada.
 */
import { timingSafeEqual } from "node:crypto";
import { procesarPendientes } from "@/lib/recordatorios";
import { procesarCola } from "@/lib/cola";
import { informeAutomatico } from "@/lib/informe-mensual";
import { avisarRetoques } from "@/lib/aplicaciones";
import { invitarAVolver, pedirOpiniones } from "@/lib/despues-cita";
import { enviarAutomaticos } from "@/lib/automatizaciones";
import { mandarSeguimientos } from "@/lib/seguimiento";
import { limpiarPracticaVencida } from "@/lib/fotos-practica";
import { enviarAnamnesisPendientes } from "@/lib/asistente";
import { modo, proveedorWhatsapp } from "@/lib/modos";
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
  // Por QR los avisos van espaciados: pocos en cada corrida para no parecer correo masivo ni pasarse del tiempo.
  const poco = proveedorWhatsapp() === "qr" && modo("whatsapp") === "real";
  return Response.json({
    recordatorios: await tarea("recordatorios", () => procesarPendientes({ limite: poco ? 20 : 100 })),
    retoques: await tarea("retoques", () => avisarRetoques(poco ? 5 : 20)), // antes de la cola: salen en esta misma corrida
    seguimientos: await tarea("seguimientos", () => mandarSeguimientos(poco ? 5 : 20)),
    volver: await tarea("volver", () => invitarAVolver(poco ? 5 : 20)),
    opiniones: await tarea("opiniones", () => pedirOpiniones(poco ? 5 : 20)),
    automaticos: await tarea("automaticos", () => enviarAutomaticos(poco ? 5 : 20)),
    cola: await tarea("cola", () => procesarCola({ limite: poco ? 10 : 50 })),
    cuestionarios: await tarea("cuestionarios", () => enviarAnamnesisPendientes()),
    informe: (await tarea("informe", () => informeAutomatico())) ?? "ok",
    practica: await tarea("practica", () => limpiarPracticaVencida()),
    calidad: await tarea("calidad", () => analizarConversaciones()),
    resumenes: (await tarea("resumenes", () => resumenesAutomaticos())) ?? "ok",
  });
}

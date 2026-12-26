import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { auditar } from "@/lib/hc";
import { getResultados, pdfResultados, POR_PARTE } from "@/lib/resultados";

export async function GET(req: Request) {
  const u = await requerir("resultados");
  const q = new URL(req.url).searchParams;
  const mes = q.get("mes") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return new Response("Mes inválido", { status: 400 });
  const { lista } = await getResultados(mes, u.rol === "medico" ? (u.profesionalId ?? -1) : null);
  const partes = Math.max(1, Math.ceil(lista.length / POR_PARTE));
  const parte = Number(q.get("parte") ?? 1);
  if (!lista.length || !Number.isInteger(parte) || parte < 1 || parte > partes) return new Response("Ese mes no tiene resultados para mostrar.", { status: 404 });
  const nombres = q.get("nombres") !== "no";
  const [org] = await db.select({ nombre: schema.organizacion.nombre }).from(schema.organizacion).limit(1);
  const suyos = lista.slice((parte - 1) * POR_PARTE, parte * POR_PARTE);
  const pdf = await pdfResultados({ mes, lista: suyos, nombres, parte, partes, generadoPor: u.nombre, clinica: org?.nombre ?? "Consulta" });
  for (const r of suyos) await auditar(u, "exportar", { pacienteId: r.pacienteId, detalle: `Resultados de ${mes} en PDF${nombres ? "" : ", sin nombres"}` });
  // Por partes: un archivo con fotos supera lo que el servidor entrega de una sola vez.
  const cuerpo = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < pdf.length; i += 256 * 1024) c.enqueue(pdf.subarray(i, i + 256 * 1024));
      c.close();
    },
  });
  return new Response(cuerpo, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="resultados-${mes}${partes > 1 ? `-parte-${parte}` : ""}.pdf"`, "Cache-Control": "private, no-store" } });
}

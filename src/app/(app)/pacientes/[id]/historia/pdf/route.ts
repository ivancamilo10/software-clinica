/** Descarga la historia clínica en PDF. Cada descarga queda en la bitácora con quién, cuándo, IP y para quién. */
import { getSesion } from "@/lib/auth";
import { accesoHC, auditar } from "@/lib/hc";
import { pdfHistoria } from "@/lib/interop";
import { puede } from "@/lib/permisos";

export async function GET(req: Request, ctx: RouteContext<"/pacientes/[id]/historia/pdf">) {
  const u = await getSesion();
  if (!u) return new Response("Ingresa al sistema.", { status: 401 });
  const pacienteId = Number((await ctx.params).id);
  if (!Number.isInteger(pacienteId) || pacienteId <= 0) return new Response("Paciente no encontrado.", { status: 404 });
  if (!(await accesoHC(u, pacienteId)).ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó descargar la historia en PDF" });
    return new Response("No tienes acceso a esta historia clínica.", { status: 403 });
  }
  const q = new URL(req.url).searchParams;
  const ver = q.has("ver"); // se abre en el visor para imprimir, en vez de descargarse
  const para = (q.get("para") ?? "").trim().slice(0, 160);
  const pdf = await pdfHistoria(pacienteId, u.nombre, puede(u.rol, "fotos"), para);
  if (!pdf) return new Response("Paciente no encontrado.", { status: 404 });
  await auditar(u, ver ? "imprimir_hc" : "descargar_hc", { pacienteId, detalle: `${ver ? "Imprimió la historia clínica" : "Descargó la historia en PDF"}${para ? ` para: ${para}` : ""}` });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${ver ? "inline" : "attachment"}; filename="historia-${pacienteId}.pdf"`, "Cache-Control": "private, no-store" } });
}

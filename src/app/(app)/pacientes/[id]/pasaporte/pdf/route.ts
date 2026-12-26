/** Descarga el pasaporte estético. Exige acceso a la historia y queda auditado. */
import { getSesion } from "@/lib/auth";
import { descarga } from "@/lib/csv";
import { accesoHC, auditar } from "@/lib/hc";
import { pdfPasaporte } from "@/lib/pasaporte";

export async function GET(_: Request, ctx: RouteContext<"/pacientes/[id]/pasaporte/pdf">) {
  const u = await getSesion();
  if (!u) return new Response("Ingresa al sistema.", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Paciente no encontrado.", { status: 404 });
  if (!(await accesoHC(u, id)).ok) {
    await auditar(u, "acceso_denegado", { pacienteId: id, detalle: "Intentó descargar el pasaporte estético" });
    return new Response("No tienes acceso a esta historia clínica.", { status: 403 });
  }
  const r = await pdfPasaporte(id);
  if (!r) return new Response("Este paciente aún no tiene aplicaciones firmadas.", { status: 404 });
  await auditar(u, "descargar_documento", { pacienteId: id, detalle: "Pasaporte estético en PDF" });
  return descarga(new Uint8Array(r.pdf), `pasaporte-estetico-${id}.pdf`, "application/pdf");
}

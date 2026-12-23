/** PDF del consentimiento firmado con el anexo de fotos de antes y después. Exige permiso de fotos y queda en la bitácora. */
import { getSesion } from "@/lib/auth";
import { auditar } from "@/lib/hc";
import { puede } from "@/lib/permisos";
import { getConsentimiento } from "@/lib/consentimientos";
import { pdfConsentimientoConFotos } from "@/lib/consentimiento-fotos";

export async function GET(req: Request, ctx: RouteContext<"/pacientes/[id]/consentimiento/[cid]/con-fotos">) {
  const u = await getSesion();
  if (!u) return new Response("Ingresa al sistema.", { status: 401 });
  if (!puede(u.rol, "verConsentimientos") || !puede(u.rol, "fotos")) return new Response("Tu rol no puede ver fotos clínicas.", { status: 403 });
  const { id, cid } = await ctx.params;
  const c = await getConsentimiento(Number(cid), Number(id));
  if (!c) return new Response("Consentimiento no encontrado.", { status: 404 });
  const pdf = await pdfConsentimientoConFotos(c, u);
  if (!pdf) return new Response("Este consentimiento no tiene fotos para anexar.", { status: 404 });
  await auditar(u, "descargar_documento", { pacienteId: c.pacienteId, detalle: `Consentimiento n.º ${c.id} con anexo fotográfico` });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${new URL(req.url).searchParams.has("ver") ? "inline" : "attachment"}; filename="consentimiento-${c.id}-con-fotos.pdf"`, "Cache-Control": "private, no-store" } });
}

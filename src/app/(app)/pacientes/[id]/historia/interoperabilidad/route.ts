/** Exporta la historia en JSON HL7 FHIR R4 para interoperabilidad (Ley 2015 de 2020, Res. 866 de 2021). Queda en la bitácora. */
import { getSesion } from "@/lib/auth";
import { accesoHC, auditar } from "@/lib/hc";
import { bundleFhir } from "@/lib/interop";

export async function GET(req: Request, ctx: RouteContext<"/pacientes/[id]/historia/interoperabilidad">) {
  const u = await getSesion();
  if (!u) return new Response("Ingresa al sistema.", { status: 401 });
  const pacienteId = Number((await ctx.params).id);
  if (!Number.isInteger(pacienteId) || pacienteId <= 0) return new Response("Paciente no encontrado.", { status: 404 });
  if (!(await accesoHC(u, pacienteId)).ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó exportar la historia para interoperabilidad" });
    return new Response("No tienes acceso a esta historia clínica.", { status: 403 });
  }
  void req;
  const bundle = await bundleFhir(pacienteId);
  if (!bundle) return new Response("Paciente no encontrado.", { status: 404 });
  await auditar(u, "exportar_interop", { pacienteId, detalle: `Exportó la historia en FHIR (${bundle.entry.length} recursos)` });
  return new Response(JSON.stringify(bundle, null, 2), { headers: { "Content-Type": "application/fhir+json; charset=utf-8", "Content-Disposition": `attachment; filename="historia-${pacienteId}-fhir.json"`, "Cache-Control": "private, no-store" } });
}

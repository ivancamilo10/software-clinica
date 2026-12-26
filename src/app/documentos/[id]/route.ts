/** Entrega un PDF o XML guardado. Exige sesión, permiso según el tipo y, si es clínico, acceso a la historia. Queda auditado. */
import { getSesion } from "@/lib/auth";
import { leerDocumento } from "@/lib/almacen";
import { accesoHC, auditar } from "@/lib/hc";
import { ErrorServicio } from "@/lib/modos";
import { puede, type Permiso } from "@/lib/permisos";

const PERMISO: Record<string, Permiso> = { consentimiento: "verConsentimientos", factura_pdf: "facturaElectronica", factura_xml: "facturaElectronica", indicaciones: "agenda", historia: "historia", adjunto_chat: "chat", pasaporte: "historia" };

export async function GET(req: Request, ctx: RouteContext<"/documentos/[id]">) {
  const u = await getSesion();
  if (!u) return new Response("Ingresa al sistema para ver este documento.", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Documento no encontrado.", { status: 404 });
  try {
    const d = await leerDocumento(id);
    if (!d) return new Response("Documento no encontrado.", { status: 404 });
    const permitido = PERMISO[d.tipo] && puede(u.rol, PERMISO[d.tipo]) && (!["historia", "pasaporte"].includes(d.tipo) || (d.pacienteId && (await accesoHC(u, d.pacienteId)).ok));
    if (!permitido) return new Response("Tu rol no permite ver este documento.", { status: 403 });
    await auditar(u, "descargar_documento", { pacienteId: d.pacienteId ?? undefined, detalle: d.nombre });
    const descargar = new URL(req.url).searchParams.has("descargar") || !(d.mime.includes("pdf") || (d.tipo === "adjunto_chat" && /^(image|audio)\//.test(d.mime)));
    return new Response(new Uint8Array(d.datos), {
      headers: { "Content-Type": d.mime, "Content-Disposition": `${descargar ? "attachment" : "inline"}; filename="${d.nombre.replace(/[^\w.-]/g, "_")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    if (e instanceof ErrorServicio) return new Response(e.message, { status: 409 });
    throw e;
  }
}

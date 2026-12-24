/** Descarga el RIPS (JSON) de una factura electrónica del sector salud. Falta contrastarlo con los anexos de la Res. 948 de 2026: validar en el MUV. */
import { requerir } from "@/lib/auth";
import { auditar } from "@/lib/hc";
import { ripsDeFacturaElectronica } from "@/lib/facturacion";
import { getFacturaElectronica } from "@/lib/fe";
import { puedeOperarEnSede } from "@/lib/sede";

export async function GET(_: Request, ctx: RouteContext<"/factura-electronica/[id]/rips">) {
  const u = await requerir("facturacion");
  const data = await getFacturaElectronica(Number((await ctx.params).id) || 0);
  const r = data && data.f.estado === "aceptada" && (await puedeOperarEnSede(data.f.sedeId)) ? await ripsDeFacturaElectronica(data.f) : null;
  if (!r) return new Response("Factura no encontrada", { status: 404 });
  if (!r.rips) return new Response(`Falta completar: ${r.falta.join("; ")}`, { status: 409 });
  await auditar(u, "exportar", { pacienteId: data!.f.pacienteId ?? undefined, detalle: `RIPS ${r.rips.numFactura}` });
  return new Response(JSON.stringify(r.rips, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="RIPS-${data!.f.simulada ? "PRUEBA-" : ""}${r.rips.numFactura}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

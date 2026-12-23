/** Descarga el RIPS (JSON, estructura de la Resolución 2275 de 2023; la 948 de 2026 la reemplazó: validar antes de radicar) de una factura. */
import { requerir } from "@/lib/auth";
import { auditar } from "@/lib/hc";
import { ripsDeFactura } from "@/lib/facturacion";

export async function GET(_: Request, ctx: RouteContext<"/facturacion/[id]/rips">) {
  const u = await requerir("facturacion");
  const { id } = await ctx.params;
  const rips = await ripsDeFactura(Number(id));
  if (!rips) return new Response("Factura no encontrada", { status: 404 });
  await auditar(u, "exportar", { detalle: `RIPS ${rips.numFactura} (${rips.usuarios.length} usuarios)` });
  return new Response(JSON.stringify(rips, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="RIPS-${rips.numFactura}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

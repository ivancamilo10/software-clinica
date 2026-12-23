import { requerir } from "@/lib/auth";
import { descarga } from "@/lib/csv";
import { auditar } from "@/lib/hc";
import { getInforme, pdfInforme } from "@/lib/informe-mensual";

export async function GET(req: Request) {
  const u = await requerir("verIngresos");
  const mes = new URL(req.url).searchParams.get("mes") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return new Response("Mes inválido", { status: 400 });
  const pdf = await pdfInforme(await getInforme(mes));
  await auditar(u, "exportar", { detalle: `Informe mensual ${mes} en PDF` });
  return descarga(new Uint8Array(pdf), `informe-${mes}.pdf`, "application/pdf");
}

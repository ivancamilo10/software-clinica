/** PDF de la factura de ejemplo, con los datos de quien factura y un cliente inventado. */
import { requerir } from "@/lib/auth";
import { pdfDeEjemplo } from "@/lib/fe";

export async function GET() {
  await requerir("facturaElectronica");
  return new Response(new Uint8Array(await pdfDeEjemplo()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="factura-de-ejemplo.pdf"', "Cache-Control": "no-store" } });
}

/** PDF de muestra: el consentimiento con las fotos de práctica de quien lo pide. */
import { getSesion } from "@/lib/auth";
import { pdfPractica } from "@/lib/fotos-practica";
import { puede } from "@/lib/permisos";

export async function GET() {
  const u = await getSesion();
  if (!u || !puede(u.rol, "fotos")) return new Response("No autorizado", { status: 403 });
  const pdf = await pdfPractica(u);
  if (!pdf) return new Response("Toma primero una foto de práctica.", { status: 404 });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="ejemplo-antes-y-despues.pdf"', "Cache-Control": "private, no-store" } });
}

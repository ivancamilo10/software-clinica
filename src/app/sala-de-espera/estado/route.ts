/** Lo consulta la pantalla de la sala cada pocos segundos. Exige sesión y no entrega datos clínicos. */
import { getSesion } from "@/lib/auth";
import { getLlamados } from "@/lib/pantalla";
import { puede } from "@/lib/permisos";
import { getSedeActual } from "@/lib/sede";

export async function GET() {
  const u = await getSesion();
  if (!u || !puede(u.rol, "agenda")) return new Response("No autorizado", { status: 403 });
  const sede = await getSedeActual();
  return Response.json({ llamados: sede ? await getLlamados(sede.id) : [] }, { headers: { "Cache-Control": "no-store" } });
}

/** El resumen del día hablado. El texto lo arma el servidor: por aquí no se puede hacer decir otra cosa ni gastar créditos. */
import { getSesion } from "@/lib/auth";
import { getManana } from "@/lib/manana";
import { ErrorServicio } from "@/lib/modos";
import { puede } from "@/lib/permisos";
import { requerirSede } from "@/lib/sede";
import { decir, guionDelDia, huellaDe, textoDelDia, vozNatural } from "@/lib/voz";

export async function GET(req: Request) {
  const u = await getSesion();
  if (!u) return Response.json({ error: "Inicia sesión." }, { status: 401 });
  if (!puede(u.rol, "clinico")) return Response.json({ error: "Sin permiso." }, { status: 403 });
  if (!vozNatural()) return Response.json({ error: "La voz natural no está configurada." }, { status: 404 });
  const manana = await getManana(u, (await requerirSede()).id);
  const texto = textoDelDia(u.nombre, manana);
  try {
    const audio = await decir(texto, guionDelDia(u.nombre, manana), u.id);
    const igual = new URL(req.url).searchParams.get("v") === huellaDe(texto);
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": igual ? "private, max-age=600" : "no-store" } });
  } catch (e) {
    if (e instanceof ErrorServicio) return Response.json({ error: e.message }, { status: 502 });
    throw e;
  }
}

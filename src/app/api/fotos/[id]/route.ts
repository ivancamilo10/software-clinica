/** Entrega una foto clínica (o su miniatura con ?m=1) sólo a usuarios con permiso. Nunca se guarda en cachés compartidas. */
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";
import { puede } from "@/lib/permisos";

export async function GET(req: Request, ctx: RouteContext<"/api/fotos/[id]">) {
  const u = await getSesion();
  if (!u || !puede(u.rol, "fotos")) return new Response("No autorizado", { status: 403 });
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return new Response("No encontrada", { status: 404 });
  const miniatura = new URL(req.url).searchParams.get("m") === "1";
  const f = schema.fotosPaciente;
  const [fila] = await db
    .select({ datos: miniatura ? f.miniatura : f.datos, mime: f.mime })
    .from(f)
    .where(eq(f.id, n));
  if (!fila) return new Response("No encontrada", { status: 404 });
  return new Response(Buffer.from(fila.datos, "base64"), {
    headers: { "Content-Type": fila.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}

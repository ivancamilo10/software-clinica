/** Entrega una foto de práctica sólo a quien la tomó. */
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";

const f = schema.fotosPractica;

export async function GET(req: Request, ctx: RouteContext<"/api/fotos/practica/[id]">) {
  const u = await getSesion();
  if (!u) return new Response("No autorizado", { status: 403 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("No encontrada", { status: 404 });
  const mini = new URL(req.url).searchParams.get("m") === "1";
  const [x] = await db.select({ datos: mini ? f.miniatura : f.datos }).from(f).where(and(eq(f.id, id), eq(f.usuarioId, u.id)));
  if (!x) return new Response("No encontrada", { status: 404 });
  return new Response(Buffer.from(x.datos, "base64"), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}

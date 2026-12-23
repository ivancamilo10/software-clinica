/** Buscador CIE-10 por código o descripción (sin importar tildes). Cada palabra debe aparecer. */
import { and, asc, eq, ilike, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { normalizar } from "@/lib/asistente-nlu";

export async function GET(req: Request) {
  const u = await getSesion();
  if (!u) return Response.json({ error: "Sesión vencida." }, { status: 401 });
  if (!puede(u.rol, "historia")) return Response.json({ error: "Sin permiso." }, { status: 403 });
  const q = normalizar(new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  if (q.length < 2) return Response.json({ resultados: [] });
  const c = schema.cie10;
  const palabras = q.split(" ").slice(0, 6);
  const resultados = await db
    .select({ codigo: c.codigo, nombre: c.nombre })
    .from(c)
    .where(and(eq(c.activo, true), ...palabras.map((p) => ilike(c.busqueda, `%${p.replace(/[%_\\]/g, "\\$&")}%`))))
    .orderBy(sql`case when ${c.busqueda} like ${`${q}%`} then 0 else 1 end`, asc(c.codigo))
    .limit(12);
  return Response.json({ resultados });
}

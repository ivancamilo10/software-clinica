/** Fotos de práctica: mismo recorrido que las clínicas (cámara, subida, base de datos), en una tabla aparte que sí se puede borrar. */
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";
import { getFotosPractica, limpiarPracticaVencida, MAX_PRACTICA } from "@/lib/fotos-practica";
import { puede } from "@/lib/permisos";
import { recibirFoto } from "@/lib/recibir-foto";

const f = schema.fotosPractica;

export async function GET() {
  const u = await getSesion();
  if (!u || !puede(u.rol, "fotos")) return Response.json({ error: "No autorizado" }, { status: 403 });
  return Response.json({ autorizado: true, fotos: await getFotosPractica(u.id) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const u = await getSesion();
  if (!u) return Response.json({ error: "Sesión vencida. Ingresa de nuevo." }, { status: 401 });
  if (!puede(u.rol, "fotos")) return Response.json({ error: "Tu rol no puede subir fotos." }, { status: 403 });
  const r = await recibirFoto(req);
  if ("error" in r) return r.error;
  await limpiarPracticaVencida();
  const [{ n }] = await db.select({ n: count() }).from(f).where(eq(f.usuarioId, u.id));
  if (n >= MAX_PRACTICA) return Response.json({ error: "Ya tienes muchas fotos de práctica. Bórralas y sigue probando." }, { status: 409 });
  const [nueva] = await db.insert(f).values({ usuarioId: u.id, tipo: r.tipo, zona: r.zona, datos: r.datos, miniatura: r.miniatura }).returning({ id: f.id });
  return Response.json({ ok: true, id: nueva.id });
}

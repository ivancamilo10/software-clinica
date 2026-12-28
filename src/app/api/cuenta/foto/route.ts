import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSesion } from "@/lib/auth";
import { leerFotoPerfil } from "@/lib/foto-perfil";

export async function GET() {
  const u = await getSesion();
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!u) return new Response("No autorizado", { status: 401, headers });

  const [fila] = await db.select({ fotoPerfil: schema.usuarios.fotoPerfil }).from(schema.usuarios).where(eq(schema.usuarios.id, u.id));
  const foto = fila?.fotoPerfil ? leerFotoPerfil(fila.fotoPerfil) : null;
  if (!foto) return new Response("No encontrada", { status: 404, headers });

  return new Response(new Uint8Array(foto.datos), {
    headers: {
      ...headers,
      "Content-Type": foto.mime,
    },
  });
}

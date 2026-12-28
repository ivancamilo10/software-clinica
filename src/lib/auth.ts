import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { forbidden, redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { atiende, MODULO_DE, puede, type Permiso, type Rol } from "./permisos";
import { moduloActivo } from "./plan";

const { usuarios, sesiones } = schema;

export const COOKIE_SESION = "clinica_sesion";
const DURACION_MS = 12 * 60 * 60 * 1000; // una jornada laboral

/* ───────────── Sesiones en base de datos (revocables) ───────────── */

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function crearSesion(usuarioId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiraEn = new Date(Date.now() + DURACION_MS);
  await db.insert(sesiones).values({ id: hashToken(token), usuarioId, expiraEn });
  (await cookies()).set(COOKIE_SESION, token, {
    httpOnly: true, // JavaScript del navegador no puede leerla
    secure: process.env.NODE_ENV === "production", // sólo HTTPS en producción
    sameSite: "lax", // mitiga CSRF
    path: "/",
    expires: expiraEn,
  });
}

export async function destruirSesion() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESION)?.value;
  if (token) await db.delete(sesiones).where(eq(sesiones.id, hashToken(token)));
  jar.delete(COOKIE_SESION);
}

export type UsuarioSesion = {
  id: number;
  nombre: string;
  usuario: string;
  email: string | null;
  tieneFoto: boolean;
  rol: Rol;
  profesionalId: number | null;
};

/** Lee la sesión actual (una sola consulta por request gracias a `cache`). */
export const getSesion = cache(async (): Promise<UsuarioSesion | null> => {
  await connection(); // la sesión siempre se valida por request (expira, se revoca)
  const token = (await cookies()).get(COOKIE_SESION)?.value;
  if (!token) return null;
  const [fila] = await db
    .select({
      id: usuarios.id,
      nombre: usuarios.nombre,
      usuario: usuarios.usuario,
      email: usuarios.email,
      tieneFoto: sql<boolean>`${usuarios.fotoPerfil} is not null`,
      rol: usuarios.rol,
      profesionalId: usuarios.profesionalId,
    })
    .from(sesiones)
    .innerJoin(usuarios, eq(sesiones.usuarioId, usuarios.id))
    .where(and(eq(sesiones.id, hashToken(token)), gt(sesiones.expiraEn, sql`now()`), eq(usuarios.activo, true)));
  return fila ?? null;
});

/** Usuario logueado o redirección al login. */
export async function getUsuarioActual() {
  const u = await getSesion();
  if (!u) redirect("/login");
  return u;
}

/**
 * Exige un permiso. Úsalo al inicio de cada página y de cada Server Action.
 * Sin sesión → /login. Sin permiso → página 403.
 */
export async function requerir(permiso: Permiso) {
  const u = await getUsuarioActual();
  if (!puede(u.rol, permiso) || (permiso === "consultar" && !atiende(u))) forbidden();
  const modulo = MODULO_DE[permiso];
  if (modulo && !moduloActivo(modulo)) redirect(`/plan?modulo=${modulo}`);
  return u;
}

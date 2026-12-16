"use server";

import { redirect } from "next/navigation";
import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { crearSesion, destruirSesion } from "./auth";
import { hashPassword, verificarPassword } from "./password";
import { auditar } from "./hc";
import type { ActionState } from "./action-state";
import { rutaInternaSegura } from "./rutas";

const { usuarios, sesiones } = schema;

const LoginSchema = z.object({
  usuario: z.string().min(2).max(40),
  password: z.string().min(1).max(200),
  siguiente: z.string().optional(),
});

// Hash de relleno: si el usuario no existe igual se calcula scrypt, para no revelar
// por el tiempo de respuesta qué usuarios existen.
let hashRelleno: Promise<string> | null = null;

export async function iniciarSesion(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = LoginSchema.safeParse({
    usuario: String(fd.get("usuario") ?? "").trim().toLowerCase(),
    password: String(fd.get("password") ?? ""),
    siguiente: fd.get("siguiente") ? String(fd.get("siguiente")) : undefined,
  });
  if (!parsed.success) return { error: "Ingresa tu usuario y tu contraseña." };
  const { usuario, password, siguiente } = parsed.data;

  const [u] = await db.select().from(usuarios).where(eq(usuarios.usuario, usuario));
  hashRelleno ??= hashPassword("relleno-no-valido");
  const ok = await verificarPassword(password, u?.passwordHash ?? (await hashRelleno));

  if (!u || !ok || !u.activo) {
    await auditar({ nombre: `intento: ${usuario.slice(0, 40)}` }, "inicio_fallido", { detalle: !u ? "Usuario inexistente" : !u.activo ? "Usuario inactivo" : "Contraseña incorrecta" });
    await new Promise((r) => setTimeout(r, 400)); // frena ataques de fuerza bruta
    return { error: "Usuario o contraseña incorrectos." };
  }

  await db.delete(sesiones).where(and(eq(sesiones.usuarioId, u.id), lt(sesiones.expiraEn, new Date())));
  await db.update(usuarios).set({ ultimoAcceso: new Date() }).where(eq(usuarios.id, u.id));
  await crearSesion(u.id);
  await auditar(u, "inicio_sesion");

  // Sólo rutas internas (evita redirecciones abiertas a sitios externos).
  redirect(rutaInternaSegura(siguiente));
}

export async function cerrarSesion() {
  await destruirSesion();
  redirect("/login");
}

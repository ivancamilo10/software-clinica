"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { getUsuarioActual, requerir } from "./auth";
import { hashPassword, PASSWORD_MIN, verificarPassword } from "./password";
import { formToObject, idsDe, primerError, type ActionState } from "./action-state";
import { ROLES, veTodasLasSedes } from "./permisos";

const { usuarios, sesiones, profesionales, usuarioSedes } = schema;

const password = z.string().min(PASSWORD_MIN, `mínimo ${PASSWORD_MIN} caracteres`).max(200);

const UsuarioSchema = z.object({
  nombre: z.string().min(3).max(120),
  usuario: z
    .string()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/, "usuario: 3–40 caracteres, solo letras, números, punto, guion o guion bajo"),
  email: z.email("correo inválido").max(160).toLowerCase().optional(),
  rol: z.enum(ROLES),
  profesionalId: z.coerce.number().int().positive().optional(),
  password,
});

export async function crearUsuario(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("usuarios");
  const parsed = UsuarioSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { password: pw, ...d } = parsed.data;
  const sedeIds = idsDe(fd, "sedeIds");
  if (!veTodasLasSedes(d.rol) && !sedeIds.length) return { error: "Elige al menos una sede donde trabajará." };

  if (d.rol === "medico" && !d.profesionalId) return { error: "Un usuario médico debe estar vinculado a su ficha de profesional." };
  if (d.rol !== "medico") d.profesionalId = undefined;
  if (d.profesionalId) {
    const [p] = await db.select({ registro: profesionales.registro }).from(profesionales).where(eq(profesionales.id, d.profesionalId));
    if (!p) return { error: "Profesional no encontrado." };
    if (!p.registro) return { error: "Esa ficha no tiene registro médico o tarjeta profesional. Agrégalo en Profesionales antes de crear el usuario clínico." };
  }

  const [dup] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.usuario, d.usuario));
  if (dup) return { error: "Ese nombre de usuario ya está en uso." };
  if (d.email) {
    const [dupMail] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, d.email));
    if (dupMail) return { error: "Ya existe un usuario con ese correo." };
  }

  const [nuevo] = await db.insert(usuarios).values({ ...d, passwordHash: await hashPassword(pw) }).returning({ id: usuarios.id });
  if (sedeIds.length) await db.insert(usuarioSedes).values(sedeIds.map((sedeId) => ({ usuarioId: nuevo.id, sedeId })));
  revalidatePath("/usuarios");
  redirect("/usuarios");
}

/** Cambia las sedes a las que puede entrar un usuario. */
export async function actualizarSedesUsuario(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("usuarios");
  const id = Number(fd.get("id"));
  const sedeIds = idsDe(fd, "sedeIds");
  const [u] = await db.select({ rol: usuarios.rol }).from(usuarios).where(eq(usuarios.id, id));
  if (!u) return { error: "Usuario no encontrado." };
  if (!veTodasLasSedes(u.rol) && !sedeIds.length) return { error: "Debe tener al menos una sede (o desactívalo)." };
  await db.delete(usuarioSedes).where(eq(usuarioSedes.usuarioId, id));
  if (sedeIds.length) await db.insert(usuarioSedes).values(sedeIds.map((sedeId) => ({ usuarioId: id, sedeId })));
  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function alternarUsuario(fd: FormData) {
  const yo = await requerir("usuarios");
  const id = Number(fd.get("id"));
  if (id === yo.id) return; // nadie se desactiva a sí mismo (evita quedarse sin administrador)
  const [u] = await db.select({ activo: usuarios.activo }).from(usuarios).where(eq(usuarios.id, id));
  if (!u) return;
  await db.update(usuarios).set({ activo: !u.activo }).where(eq(usuarios.id, id));
  // Al desactivar, se cierran todas sus sesiones de inmediato.
  if (u.activo) await db.delete(sesiones).where(eq(sesiones.usuarioId, id));
  revalidatePath("/usuarios");
}

export async function restablecerPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("usuarios");
  const parsed = z.object({ id: z.coerce.number().int().positive(), password }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  await db.update(usuarios).set({ passwordHash: await hashPassword(parsed.data.password) }).where(eq(usuarios.id, parsed.data.id));
  await db.delete(sesiones).where(eq(sesiones.usuarioId, parsed.data.id)); // fuerza nuevo ingreso
  revalidatePath("/usuarios");
  redirect("/usuarios");
}

/** Editar perfil: cada usuario configura su correo. */
export async function actualizarPerfil(_: ActionState, fd: FormData): Promise<ActionState> {
  const yo = await getUsuarioActual();
  const parsed = z
    .object({ email: z.email("correo inválido").max(160).toLowerCase().optional() })
    .safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const email = parsed.data.email ?? null;
  if (email) {
    const [dup] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email));
    if (dup && dup.id !== yo.id) return { error: "Ese correo ya lo usa otro usuario." };
  }
  await db.update(usuarios).set({ email }).where(eq(usuarios.id, yo.id));
  redirect("/cuenta?ok=perfil");
}

/** Cada usuario cambia su propia contraseña (requiere la actual). */
export async function cambiarMiPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const yo = await getUsuarioActual();
  const parsed = z
    .object({ actual: z.string().min(1, "ingresa tu contraseña actual"), nueva: password, confirmar: z.string() })
    .refine((v) => v.nueva === v.confirmar, { message: "las contraseñas no coinciden", path: ["confirmar"] })
    .safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };

  const [u] = await db.select({ passwordHash: usuarios.passwordHash }).from(usuarios).where(eq(usuarios.id, yo.id));
  if (!u || !(await verificarPassword(parsed.data.actual, u.passwordHash))) return { error: "La contraseña actual no es correcta." };

  await db.update(usuarios).set({ passwordHash: await hashPassword(parsed.data.nueva) }).where(eq(usuarios.id, yo.id));
  redirect("/cuenta?ok=password");
}

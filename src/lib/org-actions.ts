"use server";

/** Organización, sedes, especialidades y cambio de sede activa. */
import { rutaInternaSegura } from "./rutas";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requerir } from "./auth";
import { formToObject, primerError, type ActionState } from "./action-state";
import { COOKIE_SEDE, getSedesPermitidas } from "./sede";

const { organizacion, sedes, especialidades } = schema;
const optStr = z.string().max(200).optional();

/* ───────────── Sede activa ───────────── */

/** El usuario elige en qué sede trabaja. Sólo se aceptan sedes a las que tiene acceso. */
export async function cambiarSede(fd: FormData) {
  const id = Number(fd.get("sedeId"));
  const permitidas = await getSedesPermitidas();
  if (permitidas.some((s) => s.id === id)) {
    (await cookies()).set(COOKIE_SEDE, String(id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  const volver = String(fd.get("volver") ?? "/");
  revalidatePath("/", "layout");
  redirect(rutaInternaSegura(volver));
}

/* ───────────── Organización ───────────── */

export async function guardarOrganizacion(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const parsed = z
    .object({ nombre: z.string().min(2).max(120), nit: z.string().max(30).optional(), codigoPrestador: z.string().max(20).optional(), telefono: optStr, email: z.email("correo inválido").optional(), direccion: optStr })
    .safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const datos = { nit: null, codigoPrestador: null, telefono: null, email: null, direccion: null, ...parsed.data };
  const [org] = await db.select({ id: organizacion.id }).from(organizacion).limit(1);
  if (org) await db.update(organizacion).set(datos).where(eq(organizacion.id, org.id));
  else await db.insert(organizacion).values(datos);
  revalidatePath("/", "layout");
  redirect("/organizacion?ok=org");
}

/* ───────────── Sedes ───────────── */

export async function crearSede(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const parsed = z.object({ nombre: z.string().min(2).max(80), direccion: optStr, telefono: z.string().max(30).optional() }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db.select({ id: sedes.id }).from(sedes).where(sql`lower(${sedes.nombre}) = lower(${parsed.data.nombre})`);
  if (dup) return { error: "Ya existe una sede con ese nombre." };
  await db.insert(sedes).values(parsed.data);
  revalidatePath("/", "layout");
  redirect("/organizacion?ok=sede");
}

export async function alternarSede(fd: FormData) {
  await requerir("organizacion");
  const id = Number(fd.get("id"));
  const [s] = await db.select({ activa: sedes.activa }).from(sedes).where(eq(sedes.id, id));
  if (!s) return;
  if (s.activa) {
    // Nunca dejar la organización sin ninguna sede activa.
    const [otra] = await db.select({ id: sedes.id }).from(sedes).where(and(eq(sedes.activa, true), ne(sedes.id, id))).limit(1);
    if (!otra) return;
  }
  await db.update(sedes).set({ activa: !s.activa }).where(eq(sedes.id, id));
  revalidatePath("/", "layout");
}

/* ───────────── Especialidades ───────────── */

export async function crearEspecialidad(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("organizacion");
  const parsed = z.object({ nombre: z.string().min(3).max(80) }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const [dup] = await db.select({ id: especialidades.id }).from(especialidades).where(sql`lower(${especialidades.nombre}) = lower(${parsed.data.nombre})`);
  if (dup) return { error: "Esa especialidad ya existe." };
  await db.insert(especialidades).values(parsed.data);
  revalidatePath("/organizacion");
  redirect("/organizacion?ok=esp");
}

export async function alternarEspecialidad(fd: FormData) {
  await requerir("organizacion");
  const id = Number(fd.get("id"));
  await db.update(especialidades).set({ activa: sql`not ${especialidades.activa}` }).where(eq(especialidades.id, id));
  revalidatePath("/organizacion");
}

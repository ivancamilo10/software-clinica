import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getUsuarioActual } from "./auth";
import { veTodasLasSedes } from "./permisos";

const { sedes, usuarioSedes } = schema;

/** Cookie con la sede en la que el usuario está trabajando ahora. */
export const COOKIE_SEDE = "clinica_sede";

export type SedeBasica = { id: number; nombre: string };

/** Sedes activas en las que el usuario puede trabajar. */
export const getSedesPermitidas = cache(async (): Promise<SedeBasica[]> => {
  const u = await getUsuarioActual();
  if (veTodasLasSedes(u.rol)) {
    return db.select({ id: sedes.id, nombre: sedes.nombre }).from(sedes).where(eq(sedes.activa, true)).orderBy(asc(sedes.nombre));
  }
  return db
    .select({ id: sedes.id, nombre: sedes.nombre })
    .from(usuarioSedes)
    .innerJoin(sedes, eq(usuarioSedes.sedeId, sedes.id))
    .where(and(eq(usuarioSedes.usuarioId, u.id), eq(sedes.activa, true)))
    .orderBy(asc(sedes.nombre));
});

/**
 * Sede actual: la elegida en la cookie si el usuario tiene acceso a ella; si no, la primera.
 * La cookie es sólo una preferencia: el permiso real se vuelve a comprobar aquí cada vez.
 */
export const getSedeActual = cache(async (): Promise<SedeBasica | null> => {
  const lista = await getSedesPermitidas();
  const elegida = Number((await cookies()).get(COOKIE_SEDE)?.value);
  return lista.find((s) => s.id === elegida) ?? lista[0] ?? null;
});

/** Para páginas y acciones que trabajan "dentro" de una sede (agenda, caja, panel). */
export async function requerirSede() {
  const s = await getSedeActual();
  if (!s) redirect("/sin-sede");
  return s;
}

/** ¿El usuario puede tocar datos de esta sede? (para acciones sobre un turno o pago concreto) */
export async function puedeOperarEnSede(sedeId: number) {
  return (await getSedesPermitidas()).some((s) => s.id === sedeId);
}

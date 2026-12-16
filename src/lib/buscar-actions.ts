"use server";

import { asc, ilike, or, sql, and, eq, type AnyColumn } from "drizzle-orm";
import { db, schema } from "@/db";
import { getUsuarioActual } from "./auth";
import { puede } from "./permisos";

const { pacientes } = schema;

export type PacienteEncontrado = { id: number; nombre: string; documento: string; tipoDocumento: string };

/**
 * Buscador de pacientes para los formularios (agenda, caja). Va por POST (Server Action),
 * no por la URL, para que cédulas y nombres no queden en registros ni en el historial.
 * Cada palabra debe aparecer en el nombre, los apellidos o el documento (sin importar tildes ni mayúsculas).
 */
export async function buscarPacientes(texto: string): Promise<PacienteEncontrado[]> {
  const u = await getUsuarioActual();
  if (!puede(u.rol, "pacientes") && !puede(u.rol, "caja")) return [];
  const palabras = String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[%_\\]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);
  if (!palabras.length || palabras.join("").length < 2) return [];

  const sinTildes = (col: AnyColumn) => sql`translate(lower(${col}), 'áéíóúüñ', 'aeiouun')`;
  const condiciones = palabras.map((p) => {
    const w = `%${p.toLowerCase()}%`;
    return or(sql`${sinTildes(pacientes.nombres)} like ${w}`, sql`${sinTildes(pacientes.apellidos)} like ${w}`, ilike(pacientes.documento, `${p}%`));
  });

  return db
    .select({
      id: pacientes.id,
      nombre: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`,
      documento: pacientes.documento,
      tipoDocumento: pacientes.tipoDocumento,
    })
    .from(pacientes)
    .where(and(...condiciones))
    .orderBy(asc(pacientes.apellidos), asc(pacientes.nombres))
    .limit(12);
}

/** Datos de un paciente ya elegido (p. ej. al llegar con ?paciente=12). */
export async function pacientePorId(id: number): Promise<PacienteEncontrado | null> {
  const u = await getUsuarioActual();
  if (!Number.isInteger(id) || id <= 0 || (!puede(u.rol, "pacientes") && !puede(u.rol, "caja"))) return null;
  const [p] = await db
    .select({ id: pacientes.id, nombre: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, documento: pacientes.documento, tipoDocumento: pacientes.tipoDocumento })
    .from(pacientes)
    .where(eq(pacientes.id, id));
  return p ?? null;
}
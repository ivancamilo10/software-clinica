import "server-only";
import { connection } from "next/server";
import { createHash } from "node:crypto";
import { and, asc, desc, eq, gte, lt, notInArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtHora, hoyISO, rangoDia } from "./fechas";

const { fotosPaciente, consentimientosFirmados, consentimientoRevocatorias, usuarios, turnos, pacientes } = schema;

export const TIPOS_FOTO = [
  { v: "antes", l: "Antes" },
  { v: "despues", l: "Después" },
  { v: "otra", l: "Otra" },
] as const;

export const nombreTipoFoto = (v: string) => TIPOS_FOTO.find((t) => t.v === v)?.l ?? v;

export const MAX_FOTO_BYTES = 3_500_000;

export const huellaFoto = (pacienteId: number, datos: string, fecha: Date) =>
  createHash("sha256").update(`${pacienteId}|${fecha.toISOString()}|${datos}`, "utf8").digest("hex");

/** Último consentimiento fotográfico del paciente: sólo si fue aceptado (y no revocado después) se pueden tomar fotos. */
export async function consentimientoFotos(pacienteId: number) {
  await connection();
  const filas = await db
    .select({ id: consentimientosFirmados.id, decision: consentimientosFirmados.decision, tipo: consentimientosFirmados.tipo, revocado: consentimientoRevocatorias.id })
    .from(consentimientosFirmados)
    .leftJoin(consentimientoRevocatorias, eq(consentimientoRevocatorias.consentimientoId, consentimientosFirmados.id))
    .where(eq(consentimientosFirmados.pacienteId, pacienteId))
    .orderBy(desc(consentimientosFirmados.fecha), desc(consentimientosFirmados.id));
  const ultimo = filas.find((f) => f.tipo === "imagenes");
  return ultimo && ultimo.decision === "acepta" && !ultimo.revocado ? { id: ultimo.id } : null;
}

/** Fotos del paciente, sin la imagen (se piden aparte por /api/fotos/ID). */
export async function getFotosPaciente(pacienteId: number) {
  await connection();
  const f = fotosPaciente;
  return db
    .select({ id: f.id, tipo: f.tipo, zona: f.zona, nota: f.nota, fecha: f.fecha, bytes: f.bytes, autor: usuarios.nombre })
    .from(f)
    .leftJoin(usuarios, eq(f.tomadaPor, usuarios.id))
    .where(eq(f.pacienteId, pacienteId))
    .orderBy(desc(f.fecha), desc(f.id));
}

/** Quiénes tienen cita hoy en la sede, para elegirlos con un toque. El médico ve sólo los suyos. */
export async function pacientesDeHoy(sedeId: number, profesionalId: number | null) {
  await connection();
  const { inicio, fin } = rangoDia(hoyISO());
  const filas = await db
    .select({ id: pacientes.id, nombre: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, documento: pacientes.documento, tipoDocumento: pacientes.tipoDocumento, inicio: turnos.inicio })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .where(and(eq(turnos.sedeId, sedeId), gte(turnos.inicio, inicio), lt(turnos.inicio, fin), notInArray(turnos.estado, ["cancelado", "reprogramado", "ausente"]), profesionalId ? eq(turnos.profesionalId, profesionalId) : undefined))
    .orderBy(asc(turnos.inicio));
  const vistos = new Set<number>();
  return filas.filter((f) => !vistos.has(f.id) && vistos.add(f.id)).map(({ inicio: i, ...f }) => ({ ...f, hora: fmtHora(i) }));
}

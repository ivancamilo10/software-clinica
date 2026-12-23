import "server-only";
import { connection } from "next/server";
import { and, asc, desc, eq, gte, inArray, lt, notInArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtFecha, fmtFechaHora, fmtHora, hoyISO, rangoDia } from "./fechas";
import type { Documento } from "./pdf";

const { fotosPaciente, consentimientosFirmados, consentimientoRevocatorias, usuarios, turnos, pacientes } = schema;

export const TIPOS_FOTO = [
  { v: "antes", l: "Antes" },
  { v: "despues", l: "Después" },
  { v: "otra", l: "Otra" },
] as const;

export const nombreTipoFoto = (v: string) => TIPOS_FOTO.find((t) => t.v === v)?.l ?? v;

export { huellaFoto } from "./huellas";

/** Último consentimiento fotográfico del paciente: sólo si fue aceptado (y no revocado después) se pueden tomar fotos. */
export const consentimientoFotos = (pacienteId: number) => consentimientoVigente(pacienteId, "imagenes");

/** Lo último que firmó de ese tipo, si lo aceptó y no lo ha revocado. */
export async function consentimientoVigente(pacienteId: number, tipo: "imagenes" | "difusion") {
  await connection();
  const filas = await db
    .select({ id: consentimientosFirmados.id, decision: consentimientosFirmados.decision, tipo: consentimientosFirmados.tipo, revocado: consentimientoRevocatorias.id })
    .from(consentimientosFirmados)
    .leftJoin(consentimientoRevocatorias, eq(consentimientoRevocatorias.consentimientoId, consentimientosFirmados.id))
    .where(eq(consentimientosFirmados.pacienteId, pacienteId))
    .orderBy(desc(consentimientosFirmados.fecha), desc(consentimientosFirmados.id));
  const ultimo = filas.find((f) => f.tipo === tipo);
  return ultimo && ultimo.decision === "acepta" && !ultimo.revocado ? { id: ultimo.id } : null;
}

/** Fotos del paciente, sin la imagen (se piden aparte por /api/fotos/ID). */
export async function getFotosPaciente(pacienteId: number) {
  await connection();
  const f = fotosPaciente;
  return db
    .select({ id: f.id, tipo: f.tipo, zona: f.zona, nota: f.nota, fecha: f.fecha, bytes: f.bytes, consentimientoId: f.consentimientoId, autor: usuarios.nombre })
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

type Par = { zona: string; antes: { id: number; fecha: Date } | null; despues: { id: number; fecha: Date } | null };

/** Escribe los pares antes/después en un PDF, con la fecha de cada foto. */
export async function agregarFotosPdf(d: Documento, pares: Par[]) {
  const ids = pares.flatMap((p) => [p.antes?.id, p.despues?.id]).filter((x): x is number => x != null);
  if (!ids.length) return;
  const f = fotosPaciente;
  const datos = new Map((await db.select({ id: f.id, datos: f.datos }).from(f).where(inArray(f.id, ids))).map((x) => [x.id, x]));
  for (const p of pares) {
    d.escribir(p.zona, { tam: 11, fuerte: true });
    await d.pareja([
      { rotulo: p.antes ? `Antes, ${fmtFecha(p.antes.fecha)}` : "Antes", jpeg: p.antes && (datos.get(p.antes.id)?.datos ?? null), vacio: "Sin foto de antes" },
      { rotulo: p.despues ? `Después, ${fmtFecha(p.despues.fecha)}` : "Después", jpeg: p.despues && (datos.get(p.despues.id)?.datos ?? null), vacio: "Pendiente: se toma en el control" },
    ]);
    d.nota([p.antes, p.despues].filter((x) => x != null).map((x) => `Foto n.º ${x.id}, tomada el ${fmtFechaHora(x.fecha)}.`).join("\n"));
  }
}

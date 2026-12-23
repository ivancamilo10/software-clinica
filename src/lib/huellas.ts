import { createHash } from "node:crypto";
import type { schema } from "@/db";

type Documento = Pick<
  typeof schema.consentimientosFirmados.$inferSelect,
  "pacienteId" | "titulo" | "version" | "texto" | "procedimiento" | "decision" | "firmanteNombre" | "firmanteDocumento" | "firmanteRelacion" | "parentesco" | "firma"
> & { fecha: Date };

/** Huella SHA-256 de todo lo que hace válido el documento. Si algo cambia por fuera del sistema, deja de coincidir. */
export function huellaConsentimiento(d: Documento) {
  const partes = [d.pacienteId, d.titulo, d.version, d.texto, d.procedimiento ?? "", d.decision, d.firmanteNombre, d.firmanteDocumento, d.firmanteRelacion, d.parentesco ?? "", d.firma, d.fecha.toISOString()];
  return createHash("sha256").update(partes.join("|"), "utf8").digest("hex");
}

export const huellaFoto = (pacienteId: number, datos: string, fecha: Date) =>
  createHash("sha256").update(`${pacienteId}|${fecha.toISOString()}|${datos}`, "utf8").digest("hex");

/** Huella de una aplicación en el mapa facial: quién, a quién, cuándo y todo lo que se puso. */
export const huellaAplicacion = (a: { pacienteId: number; profesionalId: number; autorNombre: string; autorRegistro: string; fecha: Date; contenido: string }) =>
  createHash("sha256").update([a.pacienteId, a.profesionalId, a.autorNombre, a.autorRegistro, a.fecha.toISOString(), a.contenido].join("|"), "utf8").digest("hex");

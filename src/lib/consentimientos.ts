import "server-only";
import { connection } from "next/server";
import { createHash } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

const { plantillasConsentimiento, consentimientosFirmados, consentimientoRevocatorias, consentimientos, organizacion } = schema;

type Documento = Pick<
  typeof consentimientosFirmados.$inferSelect,
  "pacienteId" | "titulo" | "version" | "texto" | "procedimiento" | "decision" | "firmanteNombre" | "firmanteDocumento" | "firmanteRelacion" | "parentesco" | "firma"
> & { fecha: Date };

/** Huella SHA-256 de todo lo que hace válido el documento. Si algo cambia por fuera del sistema, deja de coincidir. */
export function huellaConsentimiento(d: Documento) {
  const partes = [d.pacienteId, d.titulo, d.version, d.texto, d.procedimiento ?? "", d.decision, d.firmanteNombre, d.firmanteDocumento, d.firmanteRelacion, d.parentesco ?? "", d.firma, d.fecha.toISOString()];
  return createHash("sha256").update(partes.join("|"), "utf8").digest("hex");
}

export async function getNombreClinica() {
  const [org] = await db.select({ nombre: organizacion.nombre }).from(organizacion).limit(1);
  return org?.nombre ?? "Dra. Angélica Gnecco";
}

export async function listPlantillas({ soloActivas = false } = {}) {
  await connection();
  return db
    .select()
    .from(plantillasConsentimiento)
    .where(soloActivas ? eq(plantillasConsentimiento.activa, true) : undefined)
    .orderBy(desc(plantillasConsentimiento.activa), asc(plantillasConsentimiento.tipo), asc(plantillasConsentimiento.nombre));
}

export async function getPlantilla(id: number) {
  await connection();
  const [p] = await db.select().from(plantillasConsentimiento).where(eq(plantillasConsentimiento.id, id));
  return p ?? null;
}

/** Resumen de lo firmado por un paciente (sin el texto ni la firma, que pesan). */
export async function getConsentimientosPaciente(pacienteId: number) {
  await connection();
  const c = consentimientosFirmados;
  return db
    .select({ id: c.id, tipo: c.tipo, titulo: c.titulo, procedimiento: c.procedimiento, decision: c.decision, fecha: c.fecha, firmante: c.firmanteNombre, revocadoEn: consentimientoRevocatorias.fecha })
    .from(c)
    .leftJoin(consentimientoRevocatorias, eq(consentimientoRevocatorias.consentimientoId, c.id))
    .where(eq(c.pacienteId, pacienteId))
    .orderBy(desc(c.fecha));
}

export async function getConsentimiento(id: number, pacienteId: number) {
  await connection();
  const c = consentimientosFirmados;
  const [fila] = await db
    .select({ c, registradoPor: schema.usuarios.nombre, revocatoria: consentimientoRevocatorias })
    .from(c)
    .leftJoin(schema.usuarios, eq(c.registradoPor, schema.usuarios.id))
    .leftJoin(consentimientoRevocatorias, eq(consentimientoRevocatorias.consentimientoId, c.id))
    .where(and(eq(c.id, id), eq(c.pacienteId, pacienteId)));
  return fila ? { ...fila.c, registradoPor: fila.registradoPor, revocatoria: fila.revocatoria, integro: huellaConsentimiento(fila.c) === fila.c.huella } : null;
}

/** ¿Hay autorización de tratamiento de datos? (firmada en pantalla o aceptada en el portal de reservas). */
export async function tieneAutorizacionDatos(pacienteId: number) {
  await connection();
  const [[firmado], [portal]] = await Promise.all([
    db
      .select({ id: consentimientosFirmados.id })
      .from(consentimientosFirmados)
      .leftJoin(consentimientoRevocatorias, eq(consentimientoRevocatorias.consentimientoId, consentimientosFirmados.id))
      .where(and(eq(consentimientosFirmados.pacienteId, pacienteId), eq(consentimientosFirmados.tipo, "datos"), eq(consentimientosFirmados.decision, "acepta"), isNull(consentimientoRevocatorias.id)))
      .limit(1),
    db
      .select({ id: consentimientos.id })
      .from(consentimientos)
      .where(and(eq(consentimientos.pacienteId, pacienteId), eq(consentimientos.tipo, "tratamiento_datos"), eq(consentimientos.aceptado, true)))
      .limit(1),
  ]);
  return !!(firmado || portal);
}

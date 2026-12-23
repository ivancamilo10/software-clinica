import "server-only";
import { connection } from "next/server";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtFecha, fmtFechaHora } from "./fechas";
import { renderizarTexto } from "./consentimiento-texto";
import { Documento } from "./pdf";
import { paresAntesDespues, type FotoClinica } from "./zonas-foto";

const f = schema.fotosPractica;

export const DIAS_PRACTICA = 7;
export const MAX_PRACTICA = 40;
export const PACIENTE_PRACTICA = { id: -1, nombre: "Paciente de ejemplo", tipoDocumento: "CC", documento: "000000" };

/** Cada persona ve sólo sus propias fotos de práctica. */
export async function getFotosPractica(usuarioId: number): Promise<FotoClinica[]> {
  await connection();
  const lista = await db
    .select({ id: f.id, tipo: f.tipo, zona: f.zona, fecha: f.fecha })
    .from(f)
    .where(and(eq(f.usuarioId, usuarioId), sql`${f.fecha} > now() - make_interval(days => ${DIAS_PRACTICA})`))
    .orderBy(desc(f.fecha), desc(f.id));
  return lista.map((x) => ({ ...x, fecha: fmtFecha(x.fecha) }));
}

export async function limpiarPracticaVencida() {
  const borradas = await db.delete(f).where(lt(f.fecha, sql`now() - make_interval(days => ${DIAS_PRACTICA})`)).returning({ id: f.id });
  return borradas.length;
}

/** Muestra cómo queda el consentimiento de un paciente real, con las fotos de la práctica. No tiene firma ni validez. */
export async function pdfPractica(u: { id: number; nombre: string }) {
  const pares = paresAntesDespues(await getFotosPractica(u.id));
  if (!pares.length) return null;
  const ids = pares.flatMap((p) => [p.antes?.id, p.despues?.id]).filter((x): x is number => x != null);
  const [[org], [plantilla], filas] = await Promise.all([
    db.select().from(schema.organizacion).limit(1),
    db.select().from(schema.plantillasConsentimiento).where(eq(schema.plantillasConsentimiento.nombre, "Consentimiento para láser")).limit(1),
    db.select({ id: f.id, datos: f.datos }).from(f).where(and(eq(f.usuarioId, u.id), inArray(f.id, ids))),
  ]);
  const datos = new Map(filas.map((x) => [x.id, x.datos]));
  const clinica = org?.nombre ?? "Consulta";
  const d = await Documento.crear({
    titulo: "Ejemplo: consentimiento con antes y después",
    subtitulo: "Documento de práctica, sin firma y sin validez",
    encabezado: [org?.nombre, org?.direccion, org?.telefono],
  });
  if (plantilla) d.escribir(renderizarTexto(plantilla.texto, { paciente: PACIENTE_PRACTICA.nombre, documento: "CC 000000", clinica, procedimiento: `Tratamiento de ejemplo, ${pares.map((p) => p.zona.toLowerCase()).join(", ")}`, fecha: fmtFecha(new Date()), profesional: u.nombre }));
  d.seccion("Antes y después");
  for (const p of pares) {
    d.escribir(p.zona, { tam: 11, fuerte: true });
    await d.pareja([
      { rotulo: p.antes ? `Antes, ${p.antes.fecha}` : "Antes", jpeg: p.antes && (datos.get(p.antes.id) ?? null), vacio: "Sin foto de antes" },
      { rotulo: p.despues ? `Después, ${p.despues.fecha}` : "Después", jpeg: p.despues && (datos.get(p.despues.id) ?? null), vacio: "Pendiente: se toma en el control" },
    ]);
  }
  d.nota(`Generado el ${fmtFechaHora(new Date())} por ${u.nombre}. En un paciente real, cada foto lleva además su fecha, hora y huella de seguridad.`);
  return d.terminar("PRÁCTICA. Este documento no pertenece a ningún paciente.");
}

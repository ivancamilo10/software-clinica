import "server-only";
import { connection } from "next/server";
import { desc, eq, getTableColumns } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import { fmtFecha } from "./fechas";
import { resumenCambio, type Modo } from "./foto-medida";

const { medicionesFoto: m, fotosPaciente } = schema;

export const NOTA_MEDICION = "Medida de apoyo sobre las fotos: compara cada una con la piel de alrededor. No es un diagnóstico ni reemplaza el examen.";

/** Comparaciones guardadas del paciente, la más reciente primero. Es información clínica: quien llama revisa el acceso. */
export async function getMediciones(pacienteId: number) {
  await connection();
  const [a, d] = [alias(fotosPaciente, "antes"), alias(fotosPaciente, "despues")];
  return db
    .select({ ...getTableColumns(m), zona: a.zona, fechaAntes: a.fecha, fechaDespues: d.fecha })
    .from(m)
    .innerJoin(a, eq(m.antesId, a.id))
    .innerJoin(d, eq(m.despuesId, d.id))
    .where(eq(m.pacienteId, pacienteId))
    .orderBy(desc(m.fecha), desc(m.id));
}
export type Medicion = Awaited<ReturnType<typeof getMediciones>>[number];

export const fotosDeMedicion = (x: Medicion) => `${x.zona ?? "Sin zona"}: ${fmtFecha(x.fechaAntes)} (n.º ${x.antesId}) y ${fmtFecha(x.fechaDespues)} (n.º ${x.despuesId})`;

/** Todo el resultado en texto, para la historia impresa. */
export const detalleMedicion = (x: Medicion) =>
  [
    x.anuladaEn && `ANULADA por ${x.anuladaPor}: ${x.motivoAnulacion}.`,
    resumenCambio(x.cambio, x.modo as Modo),
    `Zona marcada que se distingue: ${Math.round(x.areaAntes)} % antes, ${Math.round(x.areaDespues)} % después.`,
    ...x.avisos,
    x.nota && `Nota: ${x.nota}`,
  ]
    .filter(Boolean)
    .join(" ");

import "server-only";
import { connection } from "next/server";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

const { lesiones, lesionSeguimientos, biopsias, usuarios } = schema;

export async function getDermatologia(pacienteId: number) {
  await connection();
  const ls = await db.select().from(lesiones).where(eq(lesiones.pacienteId, pacienteId)).orderBy(desc(lesiones.creadaEn));
  const segs = ls.length
    ? await db
        .select({ s: lesionSeguimientos, autor: usuarios.nombre })
        .from(lesionSeguimientos)
        .leftJoin(usuarios, eq(lesionSeguimientos.registradoPor, usuarios.id))
        .where(inArray(lesionSeguimientos.lesionId, ls.map((l) => l.id)))
        .orderBy(asc(lesionSeguimientos.fecha), asc(lesionSeguimientos.id))
    : [];
  const bs = await db.select().from(biopsias).where(eq(biopsias.pacienteId, pacienteId)).orderBy(desc(biopsias.tomadaEn));
  const conteo: Record<string, number> = {};
  for (const l of ls) if (l.estado !== "resuelta") conteo[l.zona] = (conteo[l.zona] ?? 0) + 1;
  return {
    conteo,
    lesiones: ls.map((l) => ({ l, seguimientos: segs.filter((s) => s.s.lesionId === l.id), biopsias: bs.filter((b) => b.lesionId === l.id) })),
    biopsias: bs,
  };
}

/** Biopsias de todos los pacientes que siguen sin resultado (para no perder el seguimiento de patología). */
export async function biopsiasPendientes() {
  await connection();
  return db
    .select({ b: biopsias, paciente: schema.pacientes.nombres, apellidos: schema.pacientes.apellidos })
    .from(biopsias)
    .innerJoin(schema.pacientes, eq(biopsias.pacienteId, schema.pacientes.id))
    .where(eq(biopsias.estado, "pendiente"))
    .orderBy(asc(biopsias.tomadaEn));
}

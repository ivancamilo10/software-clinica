import "server-only";
import { connection } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { encuestas, pacientes, profesionales } = schema;

export async function getEncuestas() {
  await connection();
  const filas = await db
    .select({
      e: encuestas,
      paciente: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`,
      telefono: pacientes.telefono,
      profesional: profesionales.nombre,
    })
    .from(encuestas)
    .innerJoin(pacientes, eq(encuestas.pacienteId, pacientes.id))
    .leftJoin(profesionales, eq(encuestas.profesionalId, profesionales.id))
    .orderBy(desc(encuestas.creadaEn))
    .limit(200);
  const resp = filas.filter((f) => f.e.respondidaEn);
  const prom = resp.length ? resp.reduce((a, f) => a + (f.e.puntaje ?? 0), 0) / resp.length : null;
  const nps = resp.filter((f) => f.e.recomendaria != null);
  const promotores = nps.filter((f) => (f.e.recomendaria ?? 0) >= 9).length;
  const detractores = nps.filter((f) => (f.e.recomendaria ?? 0) <= 6).length;
  return {
    filas,
    enviadas: filas.length,
    respondidas: resp.length,
    promedio: prom,
    nps: nps.length ? Math.round(((promotores - detractores) / nps.length) * 100) : null,
  };
}

export async function getEncuestaPorToken(token: string) {
  await connection();
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const [r] = await db
    .select({ e: encuestas, profesional: profesionales.nombre })
    .from(encuestas)
    .leftJoin(profesionales, eq(encuestas.profesionalId, profesionales.id))
    .where(eq(encuestas.token, token));
  return r ?? null;
}


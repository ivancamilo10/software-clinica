import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

const { borradoresIa } = schema;

/** Guarda lo que sugirió la IA, marcado como "sugerido". No toca la historia: eso sólo lo hace el profesional al firmar. */
export async function guardarBorrador(b: { tipo: "dictado" | "anamnesis_previa"; pacienteId: number; turnoId: number | null; usuarioId: number; contenido: object; modelo: string }) {
  const [t] = b.turnoId ? await db.select({ p: schema.turnos.pacienteId }).from(schema.turnos).where(eq(schema.turnos.id, b.turnoId)) : [];
  const [f] = await db
    .insert(borradoresIa)
    .values({ ...b, turnoId: t?.p === b.pacienteId ? b.turnoId : null, contenido: JSON.stringify(b.contenido) })
    .returning({ id: borradoresIa.id });
  return f.id;
}

export const borradoresSinRevisar = (pacienteId: number, usuarioId: number) =>
  db.select().from(borradoresIa).where(and(eq(borradoresIa.pacienteId, pacienteId), eq(borradoresIa.usuarioId, usuarioId), eq(borradoresIa.estado, "sugerido"))).orderBy(desc(borradoresIa.id));

export async function descartarBorradores(pacienteId: number, usuarioId: number) {
  await db.update(borradoresIa).set({ estado: "descartado", revisadoEn: new Date() }).where(and(eq(borradoresIa.pacienteId, pacienteId), eq(borradoresIa.usuarioId, usuarioId), eq(borradoresIa.estado, "sugerido")));
}

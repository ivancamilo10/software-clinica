"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { accesoHC, auditar } from "./hc";
import { getPorContactar } from "./seguimiento";
import { RESPUESTAS, type Respuesta } from "./seguimiento-reglas";

const { seguimientos } = schema;
const refrescar = () => {
  revalidatePath("/seguimiento");
  revalidatePath("/");
};

/** Se abrió el chat con el mensaje. Sólo vale para un contacto que de verdad toca hoy. */
export async function marcarSeguimiento(turnoId: number, dia: number) {
  const u = await requerir("tareas");
  const c = (await getPorContactar()).find((x) => x.turnoId === turnoId && x.dia === dia);
  if (!c) return;
  await db.insert(seguimientos).values({ turnoId: c.turnoId, pacienteId: c.pacienteId, dia: c.dia, estado: "escrito", registradoPor: u.id }).onConflictDoNothing();
  refrescar();
}

export async function anotarRespuesta(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("tareas");
  const p = z
    .object({ id: z.coerce.number().int().positive(), respuesta: z.enum(Object.keys(RESPUESTAS) as [Respuesta, ...Respuesta[]], "elige qué contestó"), nota: z.string().trim().max(500, "la nota es muy larga").optional() })
    .safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  if (p.data.respuesta === "revisar" && !p.data.nota) return { error: "Escribe qué contó el paciente, para que la doctora sepa." };
  const [r] = await db
    .update(seguimientos)
    .set({ estado: p.data.respuesta, nota: p.data.nota ?? null, respondidoEn: sql`now()`, registradoPor: u.id })
    .where(and(eq(seguimientos.id, p.data.id), eq(seguimientos.estado, "escrito")))
    .returning({ pacienteId: seguimientos.pacienteId, dia: seguimientos.dia });
  if (!r) return { error: "Este contacto ya tenía respuesta." };
  await auditar(u, "registro_dermato", { pacienteId: r.pacienteId, detalle: `Seguimiento del día ${r.dia}: ${RESPUESTAS[p.data.respuesta].l.toLowerCase()}` });
  refrescar();
  return { error: null };
}

/** El profesional cierra el aviso y deja qué se hizo. */
export async function cerrarRevision(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("clinico");
  const p = z.object({ id: z.coerce.number().int().positive(), revision: z.string("escribe qué se hizo").trim().min(5, "escribe qué se hizo").max(500) }).safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const [g] = await db.select({ pacienteId: seguimientos.pacienteId }).from(seguimientos).where(eq(seguimientos.id, p.data.id));
  if (!g || !(await accesoHC(u, g.pacienteId)).ok) return { error: "No tienes acceso a la historia de este paciente." };
  const r = await db
    .update(seguimientos)
    .set({ revision: p.data.revision, revisadoEn: sql`now()`, revisadoPor: u.nombre.slice(0, 120) })
    .where(and(eq(seguimientos.id, p.data.id), eq(seguimientos.estado, "revisar"), isNull(seguimientos.revisadoEn)))
    .returning({ id: seguimientos.id });
  if (!r.length) return { error: "Este aviso ya estaba cerrado." };
  await auditar(u, "registro_dermato", { pacienteId: g.pacienteId, detalle: `Revisó el aviso de seguimiento n.º ${p.data.id}` });
  refrescar();
  return { error: null };
}

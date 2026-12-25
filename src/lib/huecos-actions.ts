"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { requerirSede } from "./sede";

const { listaEspera, ofertasHueco, pacientes, servicios, turnos } = schema;
const id = z.coerce.number().int().positive();

/** Anota que se le ofreció esa hora, o que no le sirve para no volver a proponerlo en ella. */
export async function marcarOferta(turnoId: number, pacienteId: number, respuesta: "escrito" | "no") {
  const u = await requerir("agendar");
  const sede = await requerirSede();
  const d = z.object({ turnoId: id, pacienteId: id, respuesta: z.enum(["escrito", "no"]) }).parse({ turnoId, pacienteId, respuesta });
  const [t] = await db.select({ id: turnos.id }).from(turnos).where(and(eq(turnos.id, d.turnoId), eq(turnos.sedeId, sede.id)));
  if (!t) return;
  await db
    .insert(ofertasHueco)
    .values({ ...d, usuarioId: u.id })
    .onConflictDoUpdate({ target: [ofertasHueco.turnoId, ofertasHueco.pacienteId], set: { respuesta: d.respuesta, usuarioId: u.id } });
  revalidatePath("/huecos");
}

export async function agregarEspera(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("agendar");
  const sede = await requerirSede();
  const p = z.object({ pacienteId: z.coerce.number("elige al paciente").int().positive("elige al paciente"), servicioId: id.optional(), nota: z.string().trim().max(200).optional() }).safeParse(formToObject(fd));
  if (!p.success) return { error: primerError(p.error) };
  const d = p.data;
  const [[pac], [ya], [sv]] = await Promise.all([
    db.select({ id: pacientes.id }).from(pacientes).where(and(eq(pacientes.id, d.pacienteId), isNull(pacientes.archivadoEn))),
    db.select({ id: listaEspera.id }).from(listaEspera).where(and(eq(listaEspera.pacienteId, d.pacienteId), eq(listaEspera.sedeId, sede.id), isNull(listaEspera.cerradaEn))),
    d.servicioId ? db.select({ id: servicios.id }).from(servicios).where(and(eq(servicios.id, d.servicioId), eq(servicios.activo, true))) : [null],
  ]);
  if (!pac) return { error: "Paciente no encontrado." };
  if (d.servicioId && !sv) return { error: "Servicio no disponible." };
  const datos = { servicioId: d.servicioId ?? null, nota: d.nota || null, creadoPor: u.id };
  // Si ya estaba, se actualiza y conserva una sola línea; la fecha nueva cuenta desde hoy.
  if (ya) await db.update(listaEspera).set({ ...datos, creadoEn: sql`now()` }).where(eq(listaEspera.id, ya.id));
  else await db.insert(listaEspera).values({ ...datos, pacienteId: d.pacienteId, sedeId: sede.id });
  revalidatePath("/huecos");
  return { error: null };
}

export async function quitarEspera(esperaId: number) {
  await requerir("agendar");
  const sede = await requerirSede();
  await db.update(listaEspera).set({ cerradaEn: sql`now()` }).where(and(eq(listaEspera.id, id.parse(esperaId)), eq(listaEspera.sedeId, sede.id)));
  revalidatePath("/huecos");
}

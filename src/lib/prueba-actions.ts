"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { ActionState } from "./action-state";
import { requerir } from "./auth";
import { sembrarEjemplo } from "./ejemplo";
import { auditar } from "./hc";
import { esDePrueba } from "./prueba";

const { casosVitrina, consultas, enmiendas, fotosPaciente, borradoresIa, medicionesFoto } = schema;
const SOLO_PRUEBA = "Sólo se puede borrar en una historia de prueba.";
const idDe = (fd: FormData) => z.coerce.number().int().positive().parse(fd.get("id"));

export async function crearHistoriaEjemplo(): Promise<ActionState> {
  await requerir("configuracion");
  const r = await sembrarEjemplo();
  if ("error" in r) return r;
  revalidatePath("/pacientes");
  redirect(`/pacientes/${r.id}`);
}

export async function borrarConsultaPrueba(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consultar");
  const id = idDe(fd);
  const [c] = await db.select({ pacienteId: consultas.pacienteId }).from(consultas).where(eq(consultas.id, id));
  if (!c || !(await esDePrueba(c.pacienteId))) return { error: SOLO_PRUEBA };
  await db.transaction(async (tx) => {
    await tx.delete(enmiendas).where(eq(enmiendas.consultaId, id));
    await tx.delete(borradoresIa).where(eq(borradoresIa.consultaId, id));
    await tx.delete(consultas).where(eq(consultas.id, id));
  });
  await auditar(u, "configuracion", { pacienteId: c.pacienteId, detalle: `Borró una consulta de la historia de prueba (n.º ${id})` });
  revalidatePath(`/pacientes/${c.pacienteId}`);
  return { error: null };
}

export async function borrarFotoPrueba(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("fotos");
  const id = idDe(fd);
  const [f] = await db.select({ pacienteId: fotosPaciente.pacienteId }).from(fotosPaciente).where(eq(fotosPaciente.id, id));
  if (!f || !(await esDePrueba(f.pacienteId))) return { error: SOLO_PRUEBA };
  const [usada] = await db.select({ id: schema.lesionSeguimientos.id }).from(schema.lesionSeguimientos).where(eq(schema.lesionSeguimientos.fotoId, id)).limit(1);
  if (usada) return { error: "Está en el seguimiento de una lesión." };
  await db.transaction(async (tx) => {
    await tx.delete(casosVitrina).where(and(eq(casosVitrina.pacienteId, f.pacienteId), eq(casosVitrina.antesId, id)));
    await tx.delete(casosVitrina).where(and(eq(casosVitrina.pacienteId, f.pacienteId), eq(casosVitrina.despuesId, id)));
    await tx.delete(medicionesFoto).where(and(eq(medicionesFoto.pacienteId, f.pacienteId), or(eq(medicionesFoto.antesId, id), eq(medicionesFoto.despuesId, id))));
    await tx.delete(fotosPaciente).where(eq(fotosPaciente.id, id));
  });
  await auditar(u, "configuracion", { pacienteId: f.pacienteId, detalle: `Borró una foto de la historia de prueba (n.º ${id})` });
  revalidatePath(`/pacientes/${f.pacienteId}/fotos`);
  return { error: null };
}

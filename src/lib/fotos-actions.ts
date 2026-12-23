"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ActionState } from "./action-state";
import { getUsuarioActual, requerir } from "./auth";
import { fmtFecha } from "./fechas";
import { consentimientoFotos, getFotosPaciente } from "./fotos";
import { puede } from "./permisos";
import type { FotoClinica } from "./zonas-foto";

export type DatosFotos = { autorizado: boolean; fotos: FotoClinica[] };

/** Lo que la cámara necesita al elegir un paciente: si autorizó las fotos y cuáles tiene ya. */
export async function datosFotos(pacienteId: number): Promise<DatosFotos> {
  const u = await getUsuarioActual();
  if (!puede(u.rol, "fotos") || !Number.isInteger(pacienteId) || pacienteId <= 0) return { autorizado: false, fotos: [] };
  const [c, fotos] = await Promise.all([consentimientoFotos(pacienteId), getFotosPaciente(pacienteId)]);
  return { autorizado: !!c, fotos: fotos.map((f) => ({ id: f.id, tipo: f.tipo, zona: f.zona, fecha: fmtFecha(f.fecha) })) };
}

/** Borra las fotos de práctica de quien lo pide. Las clínicas viven en otra tabla y no se tocan. */
export async function borrarPractica(): Promise<ActionState> {
  const u = await requerir("fotos");
  await db.delete(schema.fotosPractica).where(eq(schema.fotosPractica.usuarioId, u.id));
  revalidatePath("/fotos/practica");
  return { error: null };
}

"use server";

import { revalidatePath } from "next/cache";
import { requerir } from "./auth";
import { procesarPendientes } from "./recordatorios";

/** Botón "Enviar pendientes ahora": lo mismo que hace la tarea programada. */
export async function enviarPendientesAhora() {
  await requerir("recordatorios");
  await procesarPendientes();
  revalidatePath("/recordatorios");
}

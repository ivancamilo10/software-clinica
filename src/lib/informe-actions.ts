"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "./action-state";
import { requerir } from "./auth";
import { leerConfig } from "./configuracion";
import { auditar } from "./hc";
import { enviarInforme } from "./informe-mensual";

/** Envía ya el informe del mes que se está viendo, a los correos guardados. */
export async function enviarInformeAhora(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("verIngresos");
  const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).safeParse(fd.get("mes"));
  if (!mes.success) return { error: "Elige un mes." };
  const { correos } = await leerConfig("informeMensual");
  if (!correos.length) return { error: "Primero guarda a qué correo se envía." };
  const r = await enviarInforme(mes.data, correos, u.id);
  await auditar(u, "exportar", { detalle: `Informe mensual ${mes.data} ${r.ok ? (r.simulado ? "enviado en modo de prueba" : "enviado por correo") : "no enviado"}` });
  revalidatePath("/informe-mensual");
  return { error: r.ok ? null : r.error };
}

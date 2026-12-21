"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { filas } from "./facturacion";

const { encuestas } = schema;

/** Crea el enlace de encuesta de cada turno atendido (de los últimos 30 días) que aún no tiene. */
export async function generarEncuestas(): Promise<void> {
  await requerir("encuestas");
  const r = filas<{ id: number; paciente_id: number; profesional_id: number }>(
    await db.execute(sql`
      select t.id, t.paciente_id, t.profesional_id from turnos t
      where t.estado = 'atendido' and t.inicio > now() - interval '30 days'
        and not exists (select 1 from encuestas e where e.turno_id = t.id)
      limit 200`),
  );
  for (const t of r) {
    await db
      .insert(encuestas)
      .values({ turnoId: t.id, pacienteId: t.paciente_id, profesionalId: t.profesional_id, token: randomBytes(16).toString("hex") })
      .onConflictDoNothing();
  }
  revalidatePath("/encuestas");
}

const RespSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{32}$/),
  puntaje: z.coerce.number().int().min(1, "elige de 1 a 5 estrellas").max(5),
  recomendaria: z.coerce.number().int().min(0).max(10).optional(),
  comentario: z.string().trim().max(1000).optional(),
});

/** Respuesta pública del paciente (sin sesión): el token secreto del enlace es la autorización. Sólo se responde una vez. */
export async function responderEncuesta(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = RespSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const upd = await db
    .update(encuestas)
    .set({ puntaje: d.puntaje, recomendaria: d.recomendaria ?? null, comentario: d.comentario || null, respondidaEn: sql`now()` })
    .where(and(eq(encuestas.token, d.token), isNull(encuestas.respondidaEn)))
    .returning({ id: encuestas.id });
  if (!upd.length) return { error: "Esta encuesta ya fue respondida o el enlace no es válido." };
  redirect(`/encuesta/${d.token}`);
}

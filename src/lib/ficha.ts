import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Por qué no se puede ligar un usuario a esa ficha (null si se puede): sin registro profesional nadie firma. */
export async function errorFicha(profesionalId: number): Promise<string | null> {
  const [p] = await db.select({ registro: schema.profesionales.registro }).from(schema.profesionales).where(eq(schema.profesionales.id, profesionalId));
  if (!p) return "Profesional no encontrado.";
  return p.registro ? null : "Esa ficha no tiene registro médico o tarjeta profesional. Agrégalo primero en Profesionales.";
}

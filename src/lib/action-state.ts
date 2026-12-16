import type { z } from "zod";

export type ActionState = { error: string | null };

/** Convierte un FormData en objeto plano, con "" → undefined para campos opcionales. */
export function formToObject(fd: FormData) {
  const o: Record<string, string | undefined> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string") o[k] = v.trim() === "" ? undefined : v.trim();
  }
  return o;
}

/** Lista de ids de un grupo de casillas (p. ej. varias `name="sedeIds"`). */
export function idsDe(fd: FormData, campo: string) {
  const ids = fd.getAll(campo).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)];
}

export function primerError(err: z.ZodError) {
  const i = err.issues[0];
  return i ? `${i.path.join(".") || "Formulario"}: ${i.message}` : "Datos inválidos";
}

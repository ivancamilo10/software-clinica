/** Contactos después de un procedimiento. */

/** Los días de contacto cuando el servicio exige consentimiento y nadie definió otros. */
export const DIAS_POR_DEFECTO = "1, 7";
/** Pasado este tiempo sin escribirle, ese contacto ya no tiene sentido. */
export const GRACIA = 4;

/** «1, 7 y 30» → [1, 7, 30]. `null` si hay algo que no es un número de días. */
export function leerDias(texto: string | null | undefined): number[] | null {
  const partes = (texto ?? "").split(/[\s,;y]+/).filter(Boolean);
  const n = partes.map(Number);
  if (n.some((x) => !Number.isInteger(x) || x < 1 || x > 180) || n.length > 5) return null;
  return [...new Set(n)].sort((a, b) => a - b);
}

export const RESPUESTAS = {
  bien: { l: "Está bien", tono: "bg-emerald-50 text-emerald-800" },
  molestias: { l: "Molestias que se le explicaron", tono: "bg-amber-50 text-amber-900" },
  revisar: { l: "Que lo vea la doctora", tono: "bg-rose-50 text-danger" },
  sin_respuesta: { l: "No respondió", tono: "bg-well text-muted" },
} as const;
export type Respuesta = keyof typeof RESPUESTAS;

/** Qué contacto toca hoy: el más reciente ya cumplido. Si se pasó uno, no se le escribe dos veces seguidas. */
export function contactoQueToca(dias: number[], transcurridos: number) {
  const d = dias.filter((x) => x <= transcurridos).at(-1);
  return d != null && transcurridos - d <= GRACIA ? d : null;
}

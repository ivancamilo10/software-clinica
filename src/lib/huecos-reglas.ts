/** A quién ofrecerle una hora que se liberó, y qué citas conviene confirmar por teléfono. Reglas a la vista, sin adivinar. */

export type Origen = "espera" | "retoque" | "cita" | "ausente";
export type Candidato = {
  pacienteId: number;
  origen: Origen;
  /** Por qué se propone, en una frase corta. */
  motivo: string;
  /** Sólo le sirve con este profesional. */
  profesionalId?: number | null;
  servicioId?: number | null;
  duracion?: number | null;
  /** La cita que ya tiene: se mueve en vez de crear otra. */
  cita?: { id: number; inicio: Date } | null;
};
export type Hueco = { id: number; inicio: Date; duracion: number; profesionalId: number };

const ORDEN: Origen[] = ["espera", "retoque", "cita", "ausente"];
const DIA = 86_400_000;
export const POR_HUECO = 5;

/**
 * Primero quien pidió venir antes, luego los retoques que ya tocan, quien puede adelantar su cita y quien dejó de venir.
 * Con el mismo motivo, va antes quien no suele faltar.
 */
export function elegirCandidatos(h: Hueco, todos: Candidato[], faltas: (pacienteId: number) => number, descartados: Set<number>, cuantos = POR_HUECO) {
  const vistos = new Set<number>();
  return todos
    .filter((c) => !descartados.has(c.pacienteId))
    .filter((c) => !c.profesionalId || c.profesionalId === h.profesionalId)
    .filter((c) => !c.duracion || c.duracion <= h.duracion)
    .filter((c) => !c.cita || c.cita.inicio.getTime() - h.inicio.getTime() >= 2 * DIA) // adelantar un día no compensa el cambio
    .map((c, i) => ({ c, i }))
    .sort((a, b) => ORDEN.indexOf(a.c.origen) - ORDEN.indexOf(b.c.origen) || Math.min(3, faltas(a.c.pacienteId)) - Math.min(3, faltas(b.c.pacienteId)) || a.i - b.i)
    .map((x) => x.c)
    .filter((c) => !vistos.has(c.pacienteId) && vistos.add(c.pacienteId))
    .slice(0, cuantos);
}

/** Conviene llamar si faltó a dos o más, o si faltó a su única o última cita. */
export const sueleFaltar = (faltas: number, cerradas: number, ultimaFalto: boolean) => faltas >= 2 || (faltas === 1 && (cerradas <= 2 || ultimaFalto));

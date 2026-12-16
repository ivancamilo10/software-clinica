/**
 * Festivos de Colombia, calculados para cualquier año.
 *
 * Tres tipos (Ley 51 de 1983, "Ley Emiliani"):
 * 1. Fijos: se celebran el día exacto.
 * 2. Trasladables: si no caen en lunes, pasan al lunes siguiente.
 * 3. Religiosos móviles: dependen de la fecha de Pascua (Domingo de Resurrección).
 *
 * Para otro país, reemplaza esta función por su calendario oficial.
 */

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const fecha = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const masDias = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
/** Lleva una fecha al lunes siguiente (si ya es lunes, la deja igual). */
const alLunes = (d: Date) => masDias(d, (8 - d.getUTCDay()) % 7);

/** Domingo de Pascua (algoritmo de Gauss/Meeus para el calendario gregoriano). */
export function pascua(y: number) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fecha(y, mes, dia);
}

export function festivosColombia(y: number): { fecha: string; nombre: string }[] {
  const p = pascua(y);
  const lista: [Date, string][] = [
    // Fijos
    [fecha(y, 1, 1), "Año Nuevo"],
    [fecha(y, 5, 1), "Día del Trabajo"],
    [fecha(y, 7, 20), "Día de la Independencia"],
    [fecha(y, 8, 7), "Batalla de Boyacá"],
    [fecha(y, 12, 8), "Inmaculada Concepción"],
    [fecha(y, 12, 25), "Navidad"],
    // Trasladables al lunes
    [alLunes(fecha(y, 1, 6)), "Día de los Reyes Magos"],
    [alLunes(fecha(y, 3, 19)), "Día de San José"],
    [alLunes(fecha(y, 6, 29)), "San Pedro y San Pablo"],
    [alLunes(fecha(y, 8, 15)), "Asunción de la Virgen"],
    [alLunes(fecha(y, 10, 12)), "Día de la Raza"],
    [alLunes(fecha(y, 11, 1)), "Todos los Santos"],
    [alLunes(fecha(y, 11, 11)), "Independencia de Cartagena"],
    // Móviles según Pascua
    [masDias(p, -3), "Jueves Santo"],
    [masDias(p, -2), "Viernes Santo"],
    [masDias(p, 43), "Ascensión del Señor"],
    [masDias(p, 64), "Corpus Christi"],
    [masDias(p, 71), "Sagrado Corazón"],
  ];
  // Dos festivos pueden caer el mismo lunes (ej. 2025-06-30): se unen en uno.
  const porFecha = new Map<string, string>();
  for (const [d, nombre] of lista) {
    const k = ymd(d);
    porFecha.set(k, porFecha.has(k) ? `${porFecha.get(k)} y ${nombre}` : nombre);
  }
  return [...porFecha].map(([f, nombre]) => ({ fecha: f, nombre })).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

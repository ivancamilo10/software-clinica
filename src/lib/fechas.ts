/**
 * Utilidades de fecha. La clínica trabaja en una zona horaria fija (Colombia, UTC-5, sin horario de verano).
 * Cambia APP_TIMEZONE y TZ_OFFSET si la clínica está en otro país.
 */
export const APP_TIMEZONE = "America/Bogota";
export const TZ_OFFSET = "-05:00";
const LOCALE = "es-CO";

/** Fecha de hoy en la zona de la clínica, formato YYYY-MM-DD. */
export function hoyISO(d: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE }).format(d);
}

/** Inicio y fin (exclusivo) de un día YYYY-MM-DD en la zona de la clínica. */
export function rangoDia(ymd: string) {
  const inicio = new Date(`${ymd}T00:00:00${TZ_OFFSET}`);
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio, fin };
}

export function sumarDias(ymd: string, dias: number) {
  const d = new Date(`${ymd}T12:00:00${TZ_OFFSET}`);
  d.setUTCDate(d.getUTCDate() + dias);
  return hoyISO(d);
}

/** Convierte el valor de un <input type="datetime-local"> a Date en la zona de la clínica. */
export function desdeInputLocal(valor: string) {
  return new Date(`${valor}:00${TZ_OFFSET}`);
}

export const fmtHora = (d: Date) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIMEZONE, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

export const fmtFecha = (d: Date) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIMEZONE, day: "numeric", month: "short", year: "numeric" }).format(d);

export const fmtFechaLarga = (d: Date) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIMEZONE, weekday: "short", day: "numeric", month: "short" }).format(d);

/** Fecha de documento: «21 de octubre de 2026», sin abreviar. */
export const fmtFechaDocumento = (d: Date) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIMEZONE, day: "numeric", month: "long", year: "numeric" }).format(d);

export const fmtFechaHoraDocumento = (d: Date) => `${fmtFechaDocumento(d)}, ${fmtHora(d)}`;

export const fmtFechaHora = (d: Date) => `${fmtFecha(d)} · ${fmtHora(d)}`;

/** Paquetes traídos de otro software sin fecha: no vencen. */
export const SIN_VENCIMIENTO = "2099-12-31";
export const fmtVence = (ymd: string, hoy = hoyISO()) => (ymd >= SIN_VENCIMIENTO ? "sin vencimiento" : `${ymd < hoy ? "venció" : "vence"} el ${fmtDiaISO(ymd)}`);

export function fmtDiaISO(ymd: string) {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIMEZONE, weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${ymd}T12:00:00${TZ_OFFSET}`),
  );
}

export function edad(fechaNacimiento: string | null) {
  if (!fechaNacimiento) return null;
  const hoy = hoyISO();
  const [a, m, d] = fechaNacimiento.split("-").map(Number);
  const [ha, hm, hd] = hoy.split("-").map(Number);
  let e = ha - a;
  if (hm < m || (hm === m && hd < d)) e--;
  return e;
}

export const fmtMoneda = (n: number | string) =>
  new Intl.NumberFormat(LOCALE, { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n));

/* ───────────── Horarios (Paso 4) ───────────── */

export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] as const;
export const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;

/** Día de la semana de una fecha YYYY-MM-DD: 0 = domingo … 6 = sábado. */
export const diaSemana = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

/** Lunes de la semana de una fecha. */
export function lunesDe(ymd: string) {
  const d = diaSemana(ymd);
  return sumarDias(ymd, d === 0 ? -6 : 1 - d);
}

/** Hora local "HH:MM" (24 h) de un instante. */
export const horaHHMM = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIMEZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

export const aMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const deMinutos = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

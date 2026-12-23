import { hoyISO, sumarDias } from "./fechas";

const ymd = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

/** Lee ?desde=&hasta= con un período por defecto y máximo un año. */
export function leerRango(sp: Record<string, string | string[] | undefined>, dias = 30, hastaDefecto = hoyISO()) {
  const hasta = ymd(sp.hasta) ?? hastaDefecto;
  let desde = ymd(sp.desde) ?? sumarDias(hasta, -(dias - 1));
  if (desde > hasta) desde = hasta;
  if (desde < sumarDias(hasta, -365)) desde = sumarDias(hasta, -365);
  return { desde, hasta };
}

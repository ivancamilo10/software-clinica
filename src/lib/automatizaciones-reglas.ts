/** Reglas de los mensajes que salen solos. Sin dependencias del servidor. */
import { festivosColombia } from "./festivos";
import { fmtDiaISO, horaHHMM, hoyISO } from "./fechas";

export type Automatico = "inasistencias" | "paquetes" | "presupuestos" | "saldos" | "cumpleanos";

/** Cómo se llama cada uno y cuándo sale. */
export const AUTOMATICO_INFO: Record<Automatico, { titulo: string; cuando: string }> = {
  inasistencias: { titulo: "Recuperar a quien no vino", cuando: "Al día siguiente de una cita marcada «No asistió», le ofrece otra fecha." },
  paquetes: { titulo: "Sesiones por vencer", cuando: "Faltando 20 días para que venza un paquete con sesiones sin usar y sin cita puesta." },
  presupuestos: { titulo: "Presupuesto sin respuesta", cuando: "A los 4 días de un presupuesto entregado que nadie ha aceptado ni rechazado. Una sola vez." },
  saldos: { titulo: "Saldo pendiente", cuando: "Una vez al mes, si un presupuesto aceptado lleva más de 30 días sin abonos. No dice cuánto debe." },
  cumpleanos: { titulo: "Feliz cumpleaños", cuando: "El día del cumpleaños. Si cae domingo o festivo, no se envía." },
};

/**
 * Cuándo se le puede escribir a un paciente para invitarlo, ofrecerle o cobrarle (Ley 2300 de 2023):
 * lunes a viernes de 7 a. m. a 7 p. m. y sábados de 8 a. m. a 3 p. m.; domingos y festivos, nunca. Aquí se usa un margen menor.
 */
export function horaDeEscribir(d = new Date()) {
  const hoy = hoyISO(d);
  const hora = Number(horaHHMM(d).slice(0, 2));
  const dia = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  if (dia === 0 || festivosColombia(Number(hoy.slice(0, 4))).some((f) => f.fecha === hoy)) return false;
  return hora >= 8 && hora < (dia === 6 ? 15 : 18);
}

const primero = (nombre: string) => nombre.trim().split(" ")[0];

/** Ninguno nombra el tratamiento ni el valor: otra persona puede leer la pantalla del celular. */
export const MENSAJES: Record<Automatico, (nombre: string, fecha?: string) => string> = {
  inasistencias: (n) => `Hola ${primero(n)}, te esperamos en tu cita con la Dra. Angélica Gnecco y no pudimos verte. ¿Está todo bien? Si quieres otra fecha, responde *agendar* y la buscamos por aquí.`,
  paquetes: (n, f) => `Hola ${primero(n)}, todavía tienes sesiones por usar en el consultorio de la Dra. Angélica Gnecco${f ? ` y vencen el ${fmtDiaISO(f)}` : ""}. Responde *agendar* y te apartamos un espacio.`,
  presupuestos: (n) => `Hola ${primero(n)}, ¿pudiste revisar el presupuesto que te entregamos en el consultorio de la Dra. Angélica Gnecco? Si tienes alguna duda, escríbenos por aquí y te ayudamos.`,
  saldos: (n) => `Hola ${primero(n)}, te recordamos con cariño que tienes un saldo pendiente en el consultorio de la Dra. Angélica Gnecco. Si ya lo pagaste o quieres revisarlo, escríbenos por aquí.`,
  cumpleanos: (n) => `¡Feliz cumpleaños, ${primero(n)}! La Dra. Angélica Gnecco y todo su equipo te desean un día muy especial.`,
};

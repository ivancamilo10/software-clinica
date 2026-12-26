/** Mensajes después de la cita. Sin dependencias del servidor. */
import { fmtDiaISO } from "./fechas";

/** Sólo direcciones de Google: el botón lo ven los pacientes. */
export function esEnlaceGoogle(v: string) {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.port && /^(g\.page|g\.co|maps\.app\.goo\.gl|((www|search|maps)\.)?google\.com(\.co)?)$/.test(u.hostname);
  } catch {
    return false;
  }
}

const primero = (nombre: string) => nombre.trim().split(" ")[0];

/** Ninguno nombra el tratamiento: otra persona puede leer la pantalla del celular. */
export const mensajeVolver = (nombre: string, fecha: string) =>
  `Hola ${primero(nombre)}, te escribimos del consultorio de la Dra. Angélica Gnecco. Se acerca la fecha de tu control, hacia el ${fmtDiaISO(fecha)}. ¿Te apartamos un espacio? Responde *agendar* y lo hacemos por aquí.`;
export const mensajeOpinion = (nombre: string, enlace: string) => `Hola ${primero(nombre)}, gracias por visitar a la Dra. Angélica Gnecco. ¿Nos cuentas cómo te fue? Es menos de un minuto: ${enlace}`;

/** «María Fernanda» + «Gómez Ruiz» → «María G.»: así se llama en la sala sin decir quién es a los demás. */
export const nombreDiscreto = (nombres: string, apellidos: string) => `${primero(nombres)}${apellidos.trim() ? ` ${apellidos.trim()[0].toLocaleUpperCase("es")}.` : ""}`;

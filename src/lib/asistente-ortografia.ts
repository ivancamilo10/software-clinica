/**
 * Los pacientes escriben de afán: «ola kiero ajendar una sita». Se entiende lo que quisieron decir sin tocar lo que escribieron.
 * Sin dependencias del servidor: se prueba en e2e/plataforma-logica.spec.ts.
 */
import { detectarIntencion, type Intencion } from "./asistente-nlu";
import { corregir } from "./ortografia";

const PALABRAS = `hola quisiera voy puedo podre poder asistir pedir sacar apartar reservar solicitar programar disponibilidad anular aplazar confirmo asisto
  asesora asesor persona humano hablar comunicarme recepcion recepcionista operador
  urgencia urgente emergencia respirar dificultad ahogo garganta lengua desmayo desmaye sangrando sangrado quemadura fiebre convulsion
  pesimo pesima atencion molesto molesta inconforme queja reclamo demanda estafa irrespeto responde contesta esperando decepcion
  llegue llegar estoy aqui sala espera
  indicaciones recibo enviame horario horarios ubicacion ubicados direccion parqueadero sabados formas medios preparacion
  valor costo tarifa limpieza facial manchas depilacion acne botox relleno peeling verruga lunar lunares rostro`.split(/\s+/);

const SEGURIDAD: Intencion[] = ["urgencia", "molestia", "humano"];

/**
 * Primero lo que escribió, tal cual. La versión corregida sólo decide si lo escrito no se entendió, o si revela algo que no puede esperar.
 * `enPaso`: está contestando una pregunta (su nombre, un síntoma); ahí sólo interrumpe una urgencia.
 */
export function entenderPaciente(texto: string, enPaso = false): { intencion: Intencion; texto: string } {
  const literal = detectarIntencion(texto);
  const corregido = corregir(texto, [], [], PALABRAS);
  const segunda = detectarIntencion(corregido);
  if (enPaso) return { intencion: segunda === "urgencia" ? segunda : literal, texto: corregido };
  const urge = SEGURIDAD.includes(segunda) && !SEGURIDAD.includes(literal);
  return { intencion: segunda === "urgencia" || urge || literal === "otra" ? segunda : literal, texto: corregido };
}

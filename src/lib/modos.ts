import "server-only";

/**
 * En qué modo trabaja cada servicio externo:
 * - "real": llama al proveedor.
 * - "sandbox": simulación completa para probar sin credenciales. Hay que pedirla (INTEGRACIONES_MODO=sandbox o la variable
 *   del servicio) y todo lo que produce queda marcado como simulado.
 * - "sin_configurar": falta algo. Se responde con un error claro; nunca se finge que se envió.
 */
export type Modo = "real" | "sandbox" | "sin_configurar";
export type Servicio = "whatsapp" | "ia" | "factus" | "correo";

const REQUERIDAS: Record<Servicio, string[]> = {
  whatsapp: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"],
  ia: ["OPENAI_API_KEY"],
  factus: ["FACTUS_CLIENT_ID", "FACTUS_CLIENT_SECRET", "FACTUS_USERNAME", "FACTUS_PASSWORD"],
  correo: ["RESEND_API_KEY", "CORREO_REMITENTE"],
};
const VARIABLE: Record<Servicio, string> = { whatsapp: "WHATSAPP_MODO", ia: "IA_MODO", factus: "FACTUS_MODO", correo: "CORREO_MODO" };
const NOMBRE: Record<Servicio, string> = { whatsapp: "WhatsApp", ia: "La inteligencia artificial", factus: "La facturación electrónica (Factus)", correo: "El correo" };

export const variablesFaltantes = (s: Servicio) => REQUERIDAS[s].filter((v) => !process.env[v]);

export function modo(s: Servicio): Modo {
  const propio = process.env[VARIABLE[s]]?.trim().toLowerCase();
  if (propio === "sandbox" || propio === "simulada" || propio === "mock") return "sandbox";
  if (!propio && process.env.INTEGRACIONES_MODO === "sandbox") return "sandbox";
  if (variablesFaltantes(s).length) return "sin_configurar";
  // WhatsApp y Factus llegan a pacientes y a la DIAN: además de las claves, se activan a propósito con <SERVICIO>_MODO=real.
  if ((s === "whatsapp" || s === "factus") && propio !== "real") return "sin_configurar";
  return "real";
}

/** Error de configuración o del proveedor, con un texto que se puede mostrar tal cual. */
export class ErrorServicio extends Error {
  /** false = reintentar no sirve (datos rechazados, falta configurar). */
  constructor(
    mensaje: string,
    readonly reintentable = false,
  ) {
    super(mensaje);
  }
}

export function mensajeSinConfigurar(s: Servicio) {
  const faltan = variablesFaltantes(s);
  return faltan.length
    ? `${NOMBRE[s]} no está configurado: falta ${faltan.join(", ")} en las variables de entorno.`
    : `${NOMBRE[s]} tiene credenciales pero no está activado: pon ${VARIABLE[s]}=real en las variables de entorno.`;
}

export function exigirServicio(s: Servicio): "real" | "sandbox" {
  const m = modo(s);
  if (m === "sin_configurar") throw new ErrorServicio(mensajeSinConfigurar(s));
  return m;
}

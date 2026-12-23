/**
 * Único punto de contacto con el proveedor de IA (hoy OpenAI): cambiar de proveedor es cambiar este archivo.
 * La IA sólo redacta borradores; nada entra a la historia sin revisión y firma del profesional.
 */
import "server-only";
import { ErrorServicio, exigirServicio, modo } from "./modos";
import { leerConfig } from "./configuracion";
import { gastoDelMes, registrarUso } from "./uso";
import { moduloActivo } from "./plan";

const MODELO_VOZ = () => process.env.IA_MODELO_VOZ || "gpt-transcribe";
export const MODELO_TEXTO = () => (modo("ia") === "sandbox" ? "sandbox" : process.env.IA_MODELO_TEXTO || "gpt-6-luna");

export class ErrorIA extends ErrorServicio {}

/** "simulada" sólo si se pide expresamente (pruebas y capacitación): en producción nunca se inventa texto. */
export function modoIA(): "real" | "simulada" | "sin_clave" {
  const m = modo("ia");
  return m === "sandbox" ? "simulada" : m === "real" ? "real" : "sin_clave";
}

/** Corta el consumo cuando el mes llega al tope (IA_TOPE_USD o el valor guardado en la configuración). */
export async function exigirCupo() {
  if (!moduloActivo("ia")) throw new ErrorIA("La IA hace parte del plan Avanzado.");
  exigirServicio("ia");
  const [gastado, { topeIaUsd }] = await Promise.all([gastoDelMes(["llm", "stt"]), leerConfig("presupuesto")]);
  if (gastado >= (Number(process.env.IA_TOPE_USD) || topeIaUsd)) throw new ErrorIA("Se alcanzó el tope de consumo de IA de este mes. Escríbenos por Ayuda y soporte para ampliarlo.");
}

type Quien = { usuarioId?: number | null; pacienteId?: number | null; conversacionId?: number | null };
type Origen = { modulo: "historia" | "whatsapp" | "supervision" | "ayudante"; operacion: string };

async function llamar(ruta: string, init: RequestInit) {
  let r: Response;
  try {
    r = await fetch(`${process.env.IA_URL_BASE || "https://api.openai.com/v1"}/${ruta}`, {
      ...init,
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, ...init.headers },
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ErrorIA("No hubo conexión con el servicio de IA. Intenta de nuevo en un momento.", true);
  }
  if (!r.ok) {
    console.error(`IA ${ruta}: HTTP ${r.status}`); // sin el cuerpo: puede repetir datos clínicos
    if (r.status === 401) throw new ErrorIA("El proveedor de IA rechazó la clave: revisa OPENAI_API_KEY.");
    throw new ErrorIA("El servicio de IA no respondió. Intenta de nuevo en un momento.", true);
  }
  return r.json();
}

/** Lo que "se dictó" en modo de prueba: un caso de dermatología completo. */
export const DICTADO_DEMO =
  "Paciente refiere manchas en las mejillas desde hace tres meses, que aumentan con el sol. No usa protector solar. Al examen, máculas marrones simétricas en región malar, sin eritema. " +
  "Impresión de melasma. Indico protector solar cada tres horas y control en seis semanas.";

export async function transcribir(audio: File, segundos: number, quien: Quien, modulo: "historia" | "whatsapp" = "historia"): Promise<string> {
  const simulado = exigirServicio("ia") === "sandbox";
  const base = { servicio: "stt" as const, modulo, operacion: modulo === "whatsapp" ? "nota_voz" : "dictado", segundos, simulado, ...quien };
  if (simulado) {
    await registrarUso({ ...base, modelo: "sandbox" });
    return modulo === "whatsapp" ? "Hola, quiero agendar una cita" : DICTADO_DEMO;
  }
  const fd = new FormData();
  fd.append("model", MODELO_VOZ());
  fd.append("file", audio, audio.name);
  fd.append("languages[]", "es");
  const r = (await llamar("audio/transcriptions", { method: "POST", body: fd })) as { text?: string };
  await registrarUso({ ...base, modelo: MODELO_VOZ() });
  return r.text?.trim() ?? "";
}

type Respuesta = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
};

/** Pide al modelo un JSON que cumpla el esquema. `store: false`: el proveedor no guarda la respuesta. */
export async function generarJSON<T>(o: Origen & { instrucciones: string; entrada: string; esquema: object; simulado: T; quien: Quien }): Promise<T> {
  const base = { servicio: "llm" as const, modulo: o.modulo, operacion: o.operacion, ...o.quien };
  if (exigirServicio("ia") === "sandbox") {
    const salida = JSON.stringify(o.simulado);
    await registrarUso({ ...base, modelo: "sandbox", tokensEntrada: Math.ceil((o.instrucciones.length + o.entrada.length) / 4), tokensSalida: Math.ceil(salida.length / 4), simulado: true });
    return o.simulado;
  }
  const modelo = MODELO_TEXTO();
  const r = (await llamar("responses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelo,
      input: [
        { role: "system", content: o.instrucciones },
        { role: "user", content: o.entrada },
      ],
      text: { format: { type: "json_schema", name: o.operacion, schema: o.esquema, strict: true } },
      reasoning: { effort: "low" },
      store: false,
    }),
  })) as Respuesta;
  await registrarUso({ ...base, modelo, tokensEntrada: r.usage?.input_tokens ?? 0, tokensSalida: r.usage?.output_tokens ?? 0, simulado: false });
  const texto = r.output?.flatMap((x) => (x.type === "message" ? (x.content ?? []) : [])).find((c) => c.type === "output_text")?.text;
  if (!texto || r.status === "incomplete") throw new ErrorIA("La IA devolvió una respuesta incompleta. Intenta de nuevo.", true);
  try {
    return JSON.parse(texto) as T;
  } catch {
    throw new ErrorIA("La IA devolvió una respuesta que no se pudo leer. Intenta de nuevo.", true);
  }
}

/** Quita nombre y documento antes de enviar texto al proveedor (se manda lo mínimo necesario). */
export function sinIdentificadores(texto: string, p: { nombres: string; apellidos: string; documento: string }) {
  const partes = [p.documento, ...p.nombres.split(/\s+/), ...p.apellidos.split(/\s+/)].filter((x) => x.length > 2);
  return partes.reduce((t, x) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), "[paciente]"), texto);
}

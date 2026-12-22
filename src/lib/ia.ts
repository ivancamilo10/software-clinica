/**
 * Único punto de contacto con el proveedor de IA (hoy OpenAI): cambiar de proveedor es cambiar este archivo.
 * La IA sólo redacta borradores; nada entra a la historia sin revisión y firma del profesional.
 */
import "server-only";
import { gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const MODELO_VOZ = process.env.IA_MODELO_VOZ || "gpt-transcribe";
const MODELO_TEXTO = process.env.IA_MODELO_TEXTO || "gpt-6-luna";
/** USD: por minuto de audio y por millón de tokens (precios oficiales, diciembre 2026). */
const PRECIO = { minutoVoz: 0.0045, entrada: 0.1, salida: 0.5 };

export class ErrorIA extends Error {}

/** "simulada" sólo si se pide expresamente (pruebas): en producción nunca se inventa texto. */
export function modoIA(): "real" | "simulada" | "sin_clave" {
  if (process.env.IA_MODO === "simulada") return "simulada";
  return process.env.OPENAI_API_KEY ? "real" : "sin_clave";
}

/** Corta el consumo cuando el mes llega al tope (IA_TOPE_USD, 30 por defecto). */
export async function exigirCupo() {
  if (modoIA() === "sin_clave") throw new ErrorIA("La IA aún no está configurada: falta la clave del proveedor.");
  const ahora = new Date();
  const desde = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1, 5)); // día 1, hora de Colombia
  const [{ gastado }] = await db
    .select({ gastado: sql<number>`coalesce(sum(${schema.iaUso.costoUsd}), 0)::float` })
    .from(schema.iaUso)
    .where(gte(schema.iaUso.fecha, desde));
  const tope = Number(process.env.IA_TOPE_USD) || 30;
  if (gastado >= tope) throw new ErrorIA("Se alcanzó el tope de consumo de IA de este mes. Pídele al administrador que lo amplíe.");
}

type Quien = { usuarioId: number; pacienteId: number };

async function llamar(ruta: string, init: RequestInit) {
  const r = await fetch(`https://api.openai.com/v1/${ruta}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, ...init.headers },
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) {
    console.error(`IA ${ruta}: HTTP ${r.status}`); // sin el cuerpo: puede repetir datos clínicos
    throw new ErrorIA("El servicio de IA no respondió. Intenta de nuevo en un momento.");
  }
  return r.json();
}

export async function transcribir(audio: File, segundos: number, quien: Quien): Promise<string> {
  if (modoIA() === "simulada") return "Paciente refiere manchas en las mejillas desde hace tres meses.";
  const fd = new FormData();
  fd.append("model", MODELO_VOZ);
  fd.append("file", audio, audio.name);
  fd.append("languages[]", "es");
  const r = (await llamar("audio/transcriptions", { method: "POST", body: fd })) as { text?: string };
  await db.insert(schema.iaUso).values({ ...quien, tipo: "dictado", modelo: MODELO_VOZ, segundos, costoUsd: (segundos / 60) * PRECIO.minutoVoz });
  return r.text?.trim() ?? "";
}

type Respuesta = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
};

/** Pide al modelo un JSON que cumpla el esquema. `store: false`: el proveedor no guarda la respuesta. */
export async function generarJSON<T>(o: { tipo: "dictado" | "resumen"; instrucciones: string; entrada: string; esquema: object; simulado: T; quien: Quien }): Promise<T> {
  if (modoIA() === "simulada") return o.simulado;
  const r = (await llamar("responses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELO_TEXTO,
      input: [
        { role: "system", content: o.instrucciones },
        { role: "user", content: o.entrada },
      ],
      text: { format: { type: "json_schema", name: o.tipo, schema: o.esquema, strict: true } },
      reasoning: { effort: "low" },
      store: false,
    }),
  })) as Respuesta;
  const entrada = r.usage?.input_tokens ?? 0;
  const salida = r.usage?.output_tokens ?? 0;
  await db.insert(schema.iaUso).values({ ...o.quien, tipo: o.tipo, modelo: MODELO_TEXTO, tokensEntrada: entrada, tokensSalida: salida, costoUsd: (entrada * PRECIO.entrada + salida * PRECIO.salida) / 1e6 });
  const texto = r.output?.flatMap((x) => (x.type === "message" ? (x.content ?? []) : [])).find((c) => c.type === "output_text")?.text;
  if (!texto || r.status === "incomplete") throw new ErrorIA("La IA devolvió una respuesta incompleta. Intenta de nuevo.");
  return JSON.parse(texto) as T;
}

/** Quita nombre y documento antes de enviar texto al proveedor (se manda lo mínimo necesario). */
export function sinIdentificadores(texto: string, p: { nombres: string; apellidos: string; documento: string }) {
  const partes = [p.documento, ...p.nombres.split(/\s+/), ...p.apellidos.split(/\s+/)].filter((x) => x.length > 2);
  return partes.reduce((t, x) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), "[paciente]"), texto);
}
/** Voz natural (ElevenLabs) para el resumen del día. Sólo recibe conteos y el saludo: nunca nombres de pacientes. */
import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { horaHHMM, hoyISO, rangoDia } from "./fechas";
import { resumenHablado, type Dia, type Pendiente } from "./manana-texto";
import { ErrorServicio } from "./modos";
import { registrarUso } from "./uso";

const { usoServiciosTerceros: uso } = schema;

const JULIETA = "TEevG4Ehpd4VIaH8XaAu"; // colombiana, alegre; es de la biblioteca: necesita un plan pago de ElevenLabs
const JESSICA = "cgSgspJ2msm6clMCkdW9"; // alegre, incluida en todos los planes

export const vozNatural = () => !!process.env.ELEVENLABS_API_KEY && (process.env.INTEGRACIONES_MODO !== "sandbox" || !!process.env.ELEVENLABS_URL);

const partes = (nombre: string, m: { dia: Dia; pendientes: Pendiente[] }) => resumenHablado(nombre, Number(horaHHMM(new Date()).slice(0, 2)), m.dia, m.pendientes);
export const textoDelDia = (nombre: string, m: { dia: Dia; pendientes: Pendiente[] }) => partes(nombre, m).map((p) => p.texto).join(" ");
/** El mismo texto con las marcas de ánimo que interpreta el modelo de voz. */
export const guionDelDia = (nombre: string, m: { dia: Dia; pendientes: Pendiente[] }) => partes(nombre, m).map((p) => `[${p.animo}] ${p.texto}`).join(" ");
export const huellaDe = (texto: string) => createHash("sha256").update(texto).digest("hex").slice(0, 16);
/** Una vez al día por persona: el registro de uso dice si ya sonó. */
export async function yaSonoHoy(usuarioId: number) {
  const { inicio } = rangoDia(hoyISO());
  const [r] = await db.select({ id: uso.id }).from(uso).where(and(eq(uso.servicio, "voz"), eq(uso.usuarioId, usuarioId), gte(uso.fecha, inicio))).limit(1);
  return !!r;
}
/** El saludo suena solo en la mañana. VOZ_HORARIO («5-12») permite cambiar las horas. */
export function esDeManana() {
  const [desde, hasta] = (/^(\d{1,2})-(\d{1,2})$/.exec(process.env.VOZ_HORARIO ?? "")?.slice(1) ?? ["5", "12"]).map(Number);
  const h = Number(horaHHMM(new Date()).slice(0, 2));
  return h >= desde && h < hasta;
}
/** Para «Ponme al día» en el agente: la voz natural si hoy no se ha usado; si no, la del equipo. */
export const rutaVoz = async (texto: string, usuarioId: number) => (vozNatural() && !(await yaSonoHoy(usuarioId)) ? `/api/voz?pedido=1&v=${huellaDe(texto)}` : undefined);

export async function decir(texto: string, guion: string, usuarioId: number) {
  const expresivo = { text: guion, model_id: "eleven_v4" };
  // El último intento usa el modelo anterior, que no entiende marcas de ánimo.
  const intentos = [
    ...[...new Set([process.env.ELEVENLABS_VOZ || JULIETA, JESSICA])].map((voz) => ({ voz, cuerpo: expresivo })),
    { voz: JESSICA, cuerpo: { text: texto, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.35, similarity_boost: 0.8, style: 0.5 } } },
  ];
  for (const [i, { voz, cuerpo }] of intentos.entries()) {
    const r = await fetch(`${(process.env.ELEVENLABS_URL || "https://api.elevenlabs.io").replace(/\/+$/, "")}/v1/text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": process.env.ELEVENLABS_API_KEY! },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    if (r?.ok) {
      const audio = new Uint8Array(await r.arrayBuffer());
      await registrarUso({ servicio: "voz", modulo: "ayudante", operacion: "resumen_hablado", modelo: cuerpo.model_id, tokensEntrada: cuerpo.text.length, simulado: false, usuarioId });
      return audio;
    }
    const detalle = r ? ((await r.json().catch(() => null)) as { detail?: { status?: string; code?: string } } | null)?.detail : undefined;
    console.error(`ElevenLabs: HTTP ${r?.status ?? "sin respuesta"} ${detalle?.status ?? detalle?.code ?? ""} (intento ${i + 1} de ${intentos.length})`);
    // Otro intento sólo ayuda si el problema es la voz o el plan; no si se cayó el servicio o se acabaron los créditos.
    if (!r || r.status === 429 || r.status >= 500 || /quota/.test(detalle?.status ?? "")) break;
  }
  throw new ErrorServicio("La voz natural no está disponible en este momento.", true);
}

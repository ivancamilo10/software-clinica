/** Voz natural (ElevenLabs) para el resumen del día. Sólo recibe conteos y el saludo: nunca nombres de pacientes. */
import "server-only";
import { createHash } from "node:crypto";
import { horaHHMM } from "./fechas";
import { resumenHablado, type Dia, type Pendiente } from "./manana-texto";
import { ErrorServicio } from "./modos";
import { registrarUso } from "./uso";

const JULIETA = "TEevG4Ehpd4VIaH8XaAu"; // colombiana, alegre; es de la biblioteca: necesita un plan pago de ElevenLabs
const JESSICA = "cgSgspJ2msm6clMCkdW9"; // alegre, incluida en todos los planes

export const vozNatural = () => !!process.env.ELEVENLABS_API_KEY && (process.env.INTEGRACIONES_MODO !== "sandbox" || !!process.env.ELEVENLABS_URL);

const partes = (nombre: string, m: { dia: Dia; pendientes: Pendiente[] }) => resumenHablado(nombre, Number(horaHHMM(new Date()).slice(0, 2)), m.dia, m.pendientes);
export const textoDelDia = (nombre: string, m: { dia: Dia; pendientes: Pendiente[] }) => partes(nombre, m).map((p) => p.texto).join(" ");
/** El mismo texto con las marcas de ánimo que interpreta el modelo de voz. */
export const guionDelDia = (nombre: string, m: { dia: Dia; pendientes: Pendiente[] }) => partes(nombre, m).map((p) => `[${p.animo}] ${p.texto}`).join(" ");
export const huellaDe = (texto: string) => createHash("sha256").update(texto).digest("hex").slice(0, 16);
/** Dirección del audio, o undefined si se usa la voz del equipo. Cambia con el texto: repetirlo no gasta créditos. */
export const rutaVoz = (texto: string) => (vozNatural() ? `/api/voz?v=${huellaDe(texto)}` : undefined);

const hechos = new Map<string, Uint8Array<ArrayBuffer>>();

export async function decir(texto: string, guion: string, usuarioId: number) {
  const clave = huellaDe(texto);
  const listo = hechos.get(clave);
  if (listo) return listo;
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
      if (hechos.size >= 20) hechos.delete(hechos.keys().next().value!);
      hechos.set(clave, audio);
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

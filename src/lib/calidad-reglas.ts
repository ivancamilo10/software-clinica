import { normalizar } from "./asistente-nlu";

/** Evaluación por reglas de una conversación. Sin dependencias del servidor: se prueba en e2e/logica.spec.ts. */
export type MensajeEval = { origen: "paciente" | "asesora" | "bot" | "sistema"; usuarioId: number | null; texto: string; fecha: Date };

/** Minutos entre el primer mensaje sin contestar del paciente y cada respuesta. */
export function tiemposRespuesta(mensajes: MensajeEval[], de: (m: MensajeEval) => boolean) {
  const esperas: number[] = [];
  let desde: Date | null = null;
  for (const m of mensajes) {
    if (m.origen === "paciente") desde ??= m.fecha;
    else if (m.origen !== "sistema") {
      if (desde && de(m)) esperas.push((m.fecha.getTime() - desde.getTime()) / 60_000);
      // La respuesta del bot no cuenta como atención humana: el reloj de la asesora sigue corriendo.
      if (m.origen === "asesora" || de(m)) desde = null;
    }
  }
  return { primera: esperas[0] ?? null, promedio: esperas.length ? esperas.reduce((a, b) => a + b, 0) / esperas.length : null, esperas };
}

const MOLESTIA = /\b(pesim[oa]|mal(isim)?[oa] (atencion|servicio)|molest[oa]|indignad|inconform|queja|reclamo|demanda|estafa|irrespet|grosera?|nadie (me )?(responde|contesta)|llevo (horas|dias|rato) esperando|decepcion|falta de respeto)/;
const INADECUADO = /\b(estupid|idiota|imbecil|bobada|no sea (tan )?|que pereza|ya le dije|no moleste|no joda|deje de|callese|bruto|tonto|que fastidio|no es mi problema)/;
const URGENCIA = /\b(urgencia|emergencia|no puedo respirar|dificultad para respirar|se me hincho|sangr(ado|ando)|no para de sangrar|quemadura|me queme|fiebre alta|anafila|pus)/;
const SALUDO = /\b(hola|buen[oa]s|bienvenid|con (mucho )?gusto|gracias|por favor|claro que si|disculp|lament|feliz|que estes|quedo atent)/g;
const VAGO = /\b(no se|no tengo idea|ni idea|creo que|supongo|tal vez|de pronto si)\b/;

export const hayMolestia = (t: string) => MOLESTIA.test(normalizar(t));
export const hayUrgencia = (t: string) => URGENCIA.test(normalizar(t));
export const esInadecuado = (t: string) => INADECUADO.test(normalizar(t));

const acotar = (n: number) => Math.max(1, Math.min(5, Math.round(n)));

export type Puntajes = { cortesia: number; claridad: number; exactitud: number; justificacion: string };

/** Puntajes de 1 a 5 con su porqué. Es el método de respaldo cuando no hay IA configurada. */
export function puntuarPorReglas(respuestas: string[], preguntas: string[]): Puntajes {
  const razones: string[] = [];
  const todo = respuestas.map(normalizar);
  const amables = todo.reduce((a, t) => a + (t.match(SALUDO)?.length ?? 0), 0);
  const malas = respuestas.filter(esInadecuado).length;
  let cortesia = 3 + Math.min(2, amables) - malas * 2;
  if (malas) razones.push("usó expresiones inadecuadas");
  else if (amables >= 2) razones.push("saludó y usó fórmulas de cortesía");
  else if (!amables) {
    razones.push("no saludó ni agradeció");
    cortesia -= 1;
  }

  const largos = respuestas.map((r) => r.length);
  const medio = largos.reduce((a, b) => a + b, 0) / Math.max(1, largos.length);
  let claridad = 4;
  if (medio < 15) {
    claridad = 2;
    razones.push("respondió con frases demasiado cortas");
  } else if (medio > 600) {
    claridad = 3;
    razones.push("escribió mensajes muy largos");
  } else if (medio >= 40) {
    claridad = 5;
    razones.push("explicó de forma completa");
  }

  const dudas = todo.filter((t) => VAGO.test(t)).length;
  const sinContestar = preguntas.length > respuestas.length * 2;
  let exactitud = 4 - dudas;
  if (dudas) razones.push("dio respuestas inseguras");
  if (sinContestar) {
    exactitud -= 1;
    razones.push("dejó preguntas sin contestar");
  }
  if (!dudas && !sinContestar && /\d/.test(todo.join(" "))) {
    exactitud += 1;
    razones.push("dio datos concretos");
  }
  const j = razones.join("; ");
  return { cortesia: acotar(cortesia), claridad: acotar(claridad), exactitud: acotar(exactitud), justificacion: j ? `${j[0].toUpperCase()}${j.slice(1)}.` : "Atención correcta, sin observaciones." };
}

export type AlertaDetectada = { tipo: "molestia" | "lenguaje" | "urgencia" | "demora" | "desatencion"; severidad: "media" | "alta"; detalle: string; asesoraId: number | null; en: Date };

/** Revisa toda la conversación y dice qué amerita que la administración mire. */
export function detectarAlertas(mensajes: MensajeEval[], o: { escalada: boolean; abierta: boolean; umbralPrimeraMin: number; umbralDesatencionMin: number; ahora: Date }): AlertaDetectada[] {
  const alertas: AlertaDetectada[] = [];
  const corto = (t: string) => `«${t.slice(0, 160)}»`;
  const m = mensajes.find((x) => x.origen === "paciente" && hayMolestia(x.texto));
  if (m) alertas.push({ tipo: "molestia", severidad: "alta", detalle: `El paciente expresó molestia: ${corto(m.texto)}`, asesoraId: null, en: m.fecha });
  const l = mensajes.find((x) => x.origen === "asesora" && esInadecuado(x.texto));
  if (l) alertas.push({ tipo: "lenguaje", severidad: "alta", detalle: `Lenguaje inadecuado: ${corto(l.texto)}`, asesoraId: l.usuarioId, en: l.fecha });
  const u = mensajes.find((x) => x.origen === "paciente" && hayUrgencia(x.texto));
  const atendidaPorPersona = u && mensajes.some((x) => x.origen === "asesora" && x.fecha > u.fecha);
  if (u && !o.escalada && !atendidaPorPersona) alertas.push({ tipo: "urgencia", severidad: "alta", detalle: `Posible urgencia sin escalar: ${corto(u.texto)}`, asesoraId: null, en: u.fecha });

  const ultimo = mensajes.at(-1);
  const humanas = tiemposRespuesta(mensajes, (x) => x.origen === "asesora");
  if (humanas.primera != null && humanas.primera > o.umbralPrimeraMin) {
    const primera = mensajes.find((x) => x.origen === "asesora")!;
    alertas.push({ tipo: "demora", severidad: "media", detalle: `La primera respuesta tardó ${Math.round(humanas.primera)} min (umbral ${o.umbralPrimeraMin}).`, asesoraId: primera.usuarioId, en: primera.fecha });
  }
  // Desatención: hay algo del paciente sin respuesta humana y la conversación ya no la lleva el bot.
  if (o.abierta && ultimo) {
    const ultimaAsesora = mensajes.findLast((x) => x.origen === "asesora");
    const pendiente = mensajes.find((x) => x.origen === "paciente" && (!ultimaAsesora || x.fecha > ultimaAsesora.fecha));
    const min = pendiente ? (o.ahora.getTime() - pendiente.fecha.getTime()) / 60_000 : 0;
    if (pendiente && o.escalada && min > o.umbralDesatencionMin) alertas.push({ tipo: "desatencion", severidad: "alta", detalle: `Lleva ${Math.round(min)} min esperando a una persona.`, asesoraId: ultimaAsesora?.usuarioId ?? null, en: pendiente.fecha });
  }
  return alertas;
}

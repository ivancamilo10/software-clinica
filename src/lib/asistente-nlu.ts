/**
 * Comprensión básica del asistente de WhatsApp: qué quiere el paciente, sin depender de la IA.
 * Lo urgente, la molestia y el pedido de una persona SIEMPRE se detectan aquí, antes que cualquier modelo.
 * Sin dependencias del servidor: se prueba en e2e/logica.spec.ts.
 */
export const INTENCIONES = ["urgencia", "molestia", "humano", "llegada", "agendar", "reprogramar", "cancelar", "confirmar", "mis_citas", "documentos", "clinica", "faq", "saludo", "otra"] as const;
export type Intencion = (typeof INTENCIONES)[number];

export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const REGLAS: [Intencion, RegExp][] = [
  ["urgencia", /\b(urgencia|urgente|emergencia|no (puedo|puede) respirar|dificultad para respirar|me ahogo|se me (hincho|inflamo) la (cara|garganta|lengua)|anafila|desmay|sangr(a|ado|ando) (mucho|sin parar)|no para de sangrar|quemadura|me queme|fiebre alta|perdi la vision|no veo bien|convuls|pus|necros)/],
  ["llegada", /^((h?ola|buen[oa]s?( dias| tardes| noches)?|doctora|listo)[\s,.!]*)*(ya )?(llegu?e|estoy (aqui|aca|abajo|afuera|en (la |el )?(clinica|consultorio|recepcion|sala( de espera)?|entrada|porteria)))( ya)?( (a|en|para) (la |el |mi )?(clinica|consultorio|recepcion|sala( de espera)?|cita))?[\s.,!]*$/],
  ["molestia", /\b(pesim[oa]|mal(a|isima)? (atencion|servicio)|molest[oa]|indignad|inconform|queja|reclamo|demanda|estafa|irrespet|grosera?|nadie (me )?(responde|contesta)|llevo (horas|dias|rato) esperando|hart[oa]|decepcion|falta de respeto|que falta de|descarad)/],
  ["humano", /\b(asesor[a]?|persona real|una persona|humano|hablar con (alguien|una|la doctora|un)|comunic(a|ar)me con|agente|recepcion(ista)?|operador)/],
  ["reprogramar", /\b(reprogram|reagend|cambiar (la |mi )?(cita|hora|fecha)|mover (la |mi )?cita|aplazar|otro dia para mi cita|correr (la |mi )?cita)/],
  ["cancelar", /\b(cancel(ar|o|en|a)|anular|no (puedo|voy a( poder)?|podre|alcanzo a) (ir|asistir|llegar))/],
  ["confirmar", /\b(confirm(o|ar|ada|ado)|si asisto|alli estare|ahi estare)/],
  ["mis_citas", /\b(mis? citas?( programada| agendada)?s?|cuando (es|tengo) (mi )?(cita|turno)|a que hora (es|tengo))/],
  ["documentos", /\b(factura|consentimiento|indicaciones|mi (recibo|documento)|enviame (la|el|los|las))/],
  ["agendar", /\b(agend(ar|o|a|en)|(pedir|sacar|quiero|necesito|apartar|reservar|solicitar|programar)( una| un| mi)? (cita|turno|consulta|valoracion)|cita (para|con)|disponibilidad|hay (cita|cupo|espacio)|reservar)/],
  ["clinica", /\b(que (me )?(puedo|debo) (tomar|aplicar|echar)|que (tengo|sera|crema|medicamento)|es (grave|normal|cancer|maligno)|me (salio|salieron|pica|arde|duele)|(diagnostic|recet)(a|ar|ame|o)|dosis|cuanto (tomo|me aplico)|(puedo|debo) (tomar|dejar de tomar|usar) )/],
  ["saludo", /^(h?ola+s?|buen[oa]s?( dias| tardes| noches)?|hey|que tal|menu|inicio|ayuda)[\s!.,?]*$/],
];

export function detectarIntencion(texto: string): Intencion {
  const t = normalizar(texto);
  return REGLAS.find(([, re]) => re.test(t))?.[0] ?? "otra";
}

export const esSi = (t: string) => /^(si+|sip|ci|zi|claro|ok(ay|ey|i)?|bueno|dale|listo|de acuerdo|acepto|autorizo|confirmo|correcto|perfecto|1)\b/.test(normalizar(t));
export const esNo = (t: string) => /^(no+|nop|negativo|2)\b/.test(normalizar(t));
export const esSalir = (t: string) => /^(menu|salir|volver|inicio|cancelar proceso|dejarlo asi)[\s!.]*$/.test(normalizar(t));

/** Número de opción (1 a n) si el paciente respondió con un número suelto. */
export function opcion(t: string, n: number) {
  const m = /^\s*(?:opcion\s*)?(\d{1,2})\s*[.)]?\s*$/.exec(normalizar(t));
  const v = m ? Number(m[1]) : 0;
  return v >= 1 && v <= n ? v : null;
}

/** "CC 1.234.567" o "1234567" → tipo y número. */
export function leerDocumento(t: string) {
  const s = normalizar(t).toUpperCase();
  const m = /(?:\b(CC|TI|CE|PA|RC)\b[^A-Z0-9]*)?([A-Z]{0,3}\d[\d.\s-]{3,18}\d)/.exec(s);
  if (!m) return null;
  const documento = m[2].replace(/[.\s-]/g, "");
  return documento.length >= 4 ? { tipoDocumento: m[1] ?? "CC", documento } : null;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "15/03/1990", "15 de marzo de 1990" o "1990-03-15" → YYYY-MM-DD (sólo fechas de nacimiento posibles). */
export function leerFechaNacimiento(t: string, hoy = new Date()) {
  const s = normalizar(t);
  let y = 0, m = 0, d = 0;
  let r: RegExpExecArray | null;
  if ((r = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})/.exec(s))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /(\d{1,2}) (?:de )?([a-z]+) (?:de |del )?(\d{4})/.exec(s))) {
    d = Number(r[1]);
    m = MESES.indexOf(r[2] === "setiembre" ? "septiembre" : r[2]) + 1;
    y = Number(r[3]);
  }
  const f = new Date(Date.UTC(y, m - 1, d));
  if (!m || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d || y < 1900 || f > hoy) return null;
  return f.toISOString().slice(0, 10);
}

/** Nombre escrito por el paciente → nombres y apellidos (los dos últimos, si escribió tres o más palabras). */
export function leerNombre(t: string) {
  const p = t.replace(/^(me llamo|soy|mi nombre es)\s+/i, "").replace(/[^\p{L}\s'-]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (p.length < 2 || p.length > 7) return null;
  const mayus = (x: string) => x.charAt(0).toLocaleUpperCase("es") + x.slice(1).toLocaleLowerCase("es");
  const corte = p.length === 2 ? 1 : p.length - 2;
  return { nombres: p.slice(0, corte).map(mayus).join(" "), apellidos: p.slice(corte).map(mayus).join(" ") };
}

type Faq = { id: number; nombre: string; palabras: string; respuesta: string };

/** La respuesta validada que más palabras clave comparte con la pregunta. Nunca redacta nada nuevo. */
export function buscarFaq<T extends Faq>(texto: string, faqs: T[]): T | null {
  const t = ` ${normalizar(texto).replace(/[^a-z0-9ñ ]/g, " ")} `;
  let mejor: T | null = null;
  let puntos = 0;
  for (const f of faqs) {
    const p = f.palabras.split(",").map((x) => normalizar(x)).filter(Boolean).reduce((a, k) => a + (t.includes(` ${k} `) || (k.length > 5 && t.includes(k)) ? k.split(" ").length : 0), 0);
    if (p > puntos) [mejor, puntos] = [f, p];
  }
  return mejor;
}

/** Cuestionario previo a la consulta. Cada pregunta alimenta una sección del borrador que revisa el profesional. */
export const PREGUNTAS_ANAMNESIS = [
  { k: "motivo", p: "¿Cuál es el motivo principal de tu consulta?", seccion: "motivo" },
  { k: "evolucion", p: "¿Desde cuándo lo tienes y cómo ha cambiado?", seccion: "enfermedadActual" },
  { k: "tratamientos", p: "¿Qué te has aplicado o tomado para eso? Si nada, escribe «nada».", seccion: "enfermedadActual" },
  { k: "antecedentes", p: "¿Tienes alguna enfermedad o cirugía previa? ¿Alguien de tu familia ha tenido cáncer de piel?", seccion: "antecedentes" },
  { k: "medicamentos", p: "¿Qué medicamentos tomas actualmente?", seccion: "antecedentes" },
  { k: "alergias", p: "¿Eres alérgico(a) a algún medicamento, alimento o producto?", seccion: "antecedentes" },
  { k: "sol", p: "¿Usas protector solar a diario? ¿Te expones mucho al sol?", seccion: "anamnesis" },
  { k: "embarazo", p: "Si aplica: ¿estás en embarazo o lactancia? Si no aplica, escribe «no».", seccion: "anamnesis" },
] as const;

/** Respuestas literales del paciente → borrador por secciones de la historia. */
export function borradorDeAnamnesis(r: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const q of PREGUNTAS_ANAMNESIS) {
    const v = r[q.k]?.trim();
    if (!v) continue;
    if (q.seccion === "motivo") out.motivo = v.slice(0, 200);
    else out[q.seccion] = [out[q.seccion], `${q.p.split("? ")[0].replace(/[¿?]/g, "").trim()}: ${v}`].filter(Boolean).join("\n");
  }
  return out;
}

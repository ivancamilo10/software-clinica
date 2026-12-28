/** Catálogos y textos base de la historia clínica (compartidos entre el formulario y la vista). */

export const TIPOS_DIAGNOSTICO = [
  { v: "impresion", l: "Impresión diagnóstica" },
  { v: "nuevo", l: "Confirmado nuevo" },
  { v: "repetido", l: "Confirmado repetido" },
] as const;

export const FINALIDADES = [
  { v: "diagnostico_tratamiento", l: "Diagnóstico y tratamiento" },
  { v: "control", l: "Control / seguimiento" },
  { v: "promocion_prevencion", l: "Promoción y prevención" },
  { v: "rehabilitacion", l: "Rehabilitación" },
  { v: "otra", l: "Otra" },
] as const;

export const CAUSAS_EXTERNAS = [
  { v: "enfermedad_general", l: "Enfermedad general" },
  { v: "accidente_trabajo", l: "Accidente de trabajo" },
  { v: "accidente_transito", l: "Accidente de tránsito" },
  { v: "otro_accidente", l: "Otro accidente" },
  { v: "agresion", l: "Lesión por agresión" },
  { v: "enfermedad_profesional", l: "Enfermedad profesional" },
  { v: "otra", l: "Otra" },
] as const;

export const etiqueta = (lista: readonly { v: string; l: string }[], v?: string | null) => lista.find((x) => x.v === v)?.l ?? null;

export const REVISION_SISTEMAS_NORMAL = [
  "General: niega fiebre, astenia o pérdida de peso.",
  "Respiratorio: niega tos o disnea.",
  "Cardiovascular: niega dolor torácico, palpitaciones o edemas.",
  "Digestivo: niega dolor abdominal, náuseas, vómito o cambios del ritmo intestinal.",
  "Genitourinario: niega disuria, polaquiuria o hematuria.",
  "Neurológico: niega cefalea, mareo o alteraciones de la sensibilidad.",
  "Osteomuscular: niega dolor articular o muscular.",
  "Piel: niega lesiones nuevas.",
].join("\n");

export const EXAMEN_FISICO_NORMAL = [
  "Aspecto general: buen estado general, alerta, hidratado, afebril.",
  "Cabeza y cuello: normocéfalo, sin adenopatías, tiroides no palpable.",
  "Ojos, oído y garganta: conjuntivas rosadas, escleras anictéricas, orofaringe sin hiperemia.",
  "Cardiopulmonar: ruidos cardíacos rítmicos sin soplos; murmullo vesicular conservado, sin agregados.",
  "Abdomen: blando, depresible, no doloroso, sin masas ni visceromegalias; ruidos intestinales presentes.",
  "Extremidades: sin edemas, pulsos presentes y simétricos.",
  "Neurológico: alerta, orientado, sin déficit motor ni sensitivo.",
  "Piel: sin lesiones.",
].join("\n");

export const EXAMEN_FISICO_BLANCO = ["Aspecto general:", "Cabeza y cuello:", "Ojos, oído y garganta:", "Cardiopulmonar:", "Abdomen:", "Extremidades:", "Neurológico:", "Piel:"].join("\n");

export const CAMPOS_ANTECEDENTES = [
  ["Patológicos", "antecedentesPatologicos"],
  ["Alérgicos", "antecedentesAlergicos"],
  ["Quirúrgicos", "antecedentesQuirurgicos"],
  ["VIH", "antecedentesVih"],
  ["Diabetes", "antecedentesDiabetes"],
  ["Cáncer", "antecedentesCancer"],
  ["Farmacológicos", "antecedentesFarmacologicos"],
  ["Tratamientos estéticos previos", "tratamientosEsteticosPrevios"],
  ["Tipo", "tipoTratamientoPrevio"],
  ["Fecha", "fechaTratamientoPrevio"],
  ["Resultados", "resultadosTratamientoPrevio"],
] as const;

export type AntecedentesHC = Record<(typeof CAMPOS_ANTECEDENTES)[number][1] | "otros", string>;

const leerBloque = (texto: string, etiquetas: readonly string[]) => {
  const valores = Object.fromEntries(etiquetas.map((etiqueta) => [etiqueta, ""])) as Record<string, string>;
  const patron = new RegExp(`(?:^|\\n)(${etiquetas.map((e) => e.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")).join("|")}):\\s*\\n`, "g");
  const bloques = [...texto.matchAll(patron)];
  for (const [i, bloque] of bloques.entries()) {
    const inicio = (bloque.index ?? 0) + bloque[0].length;
    const fin = bloques[i + 1]?.index ?? texto.length;
    valores[bloque[1]] = texto.slice(inicio, fin).trim();
  }
  return bloques.length ? { valores, resto: texto.slice(0, bloques[0].index).trim() } : { valores, resto: texto.trim() };
};

export function leerAntecedentesHC(texto?: string | null): AntecedentesHC {
  const etiquetas = [...CAMPOS_ANTECEDENTES.map(([etiqueta]) => etiqueta), "Otros antecedentes"];
  const { valores, resto } = leerBloque(texto ?? "", etiquetas);
  return {
    ...Object.fromEntries(CAMPOS_ANTECEDENTES.map(([etiqueta, campo]) => [campo, valores[etiqueta]])),
    otros: [resto, valores["Otros antecedentes"]].filter(Boolean).join("\n\n"),
  } as AntecedentesHC;
}

export function escribirAntecedentesHC(datos: AntecedentesHC) {
  return [
    ...CAMPOS_ANTECEDENTES.map(([etiqueta, campo]) => datos[campo].trim() ? `${etiqueta}:\n${datos[campo].trim()}` : ""),
    datos.otros.trim() ? `Otros antecedentes:\n${datos.otros.trim()}` : "",
  ].filter(Boolean).join("\n\n");
}

export function leerExamenFisico(texto?: string | null) {
  const { valores, resto } = leerBloque(texto ?? "", ["Evaluación general del estado de salud.", "Análisis detallado de la zona a tratar.", "Hallazgos adicionales"]);
  return { evaluacionGeneral: valores["Evaluación general del estado de salud."], analisisZona: valores["Análisis detallado de la zona a tratar."], otros: [resto, valores["Hallazgos adicionales"]].filter(Boolean).join("\n\n") };
}

export function escribirExamenFisico(evaluacionGeneral: string, analisisZona: string, otros: string) {
  const partes = [
    evaluacionGeneral.trim() ? `Evaluación general del estado de salud.:\n${evaluacionGeneral.trim()}` : "",
    analisisZona.trim() ? `Análisis detallado de la zona a tratar.:\n${analisisZona.trim()}` : "",
    otros.trim() ? `Hallazgos adicionales:\n${otros.trim()}` : "",
  ].filter(Boolean);
  return partes.join("\n\n");
}

export function leerAnamnesis(texto?: string | null) {
  const { valores, resto } = leerBloque(texto ?? "", ["Expectativas y deseos del paciente", "Anamnesis"]);
  return {
    expectativas: valores["Expectativas y deseos del paciente"],
    anamnesis: [resto, valores.Anamnesis].filter(Boolean).join("\n\n"),
  };
}

export function escribirAnamnesis(expectativas: string, anamnesis: string) {
  return [
    expectativas.trim() ? `Expectativas y deseos del paciente:\n${expectativas.trim()}` : "",
    anamnesis.trim() ? `Anamnesis:\n${anamnesis.trim()}` : "",
  ].filter(Boolean).join("\n\n");
}

/** Un apellido compuesto se conserva completo; para los demás, el último término es el segundo apellido. */
export function separarApellidos(apellidos: string) {
  const palabras = apellidos.trim().split(/\s+/).filter(Boolean);
  if (palabras.length < 2) return [palabras[0] ?? "", ""] as const;
  return [palabras.slice(0, -1).join(" "), palabras.at(-1)!] as const;
}

/** IMC y su categoría (OMS, adultos). */
export function imc(pesoKg?: number | null, tallaCm?: number | null) {
  if (!pesoKg || !tallaCm) return null;
  const valor = pesoKg / (tallaCm / 100) ** 2;
  const categoria = valor < 18.5 ? "Bajo peso" : valor < 25 ? "Normal" : valor < 30 ? "Sobrepeso" : "Obesidad";
  return { valor, categoria };
}

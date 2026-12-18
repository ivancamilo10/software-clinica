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

/** IMC y su categoría (OMS, adultos). */
export function imc(pesoKg?: number | null, tallaCm?: number | null) {
  if (!pesoKg || !tallaCm) return null;
  const valor = pesoKg / (tallaCm / 100) ** 2;
  const categoria = valor < 18.5 ? "Bajo peso" : valor < 25 ? "Normal" : valor < 30 ? "Sobrepeso" : "Obesidad";
  return { valor, categoria };
}

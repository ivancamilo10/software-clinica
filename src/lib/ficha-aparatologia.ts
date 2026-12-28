import { z } from "zod";

export const ANTECEDENTES_FAMILIARES_APARATOLOGIA = [
  ["Hipertensión", "familiaHipertension"],
  ["Cáncer", "familiaCancer"],
  ["Diabetes", "familiaDiabetes"],
  ["Otras enfermedades padecidas en la familia", "familiaOtros"],
] as const;

export const ANTECEDENTES_PERSONALES_APARATOLOGIA = [
  ["Hipertensión", "personalHipertension"],
  ["Cáncer", "personalCancer"],
  ["Diabetes", "personalDiabetes"],
  ["VIH", "personalVih"],
  ["Alergias", "personalAlergias"],
  ["Marcapasos", "personalMarcapasos"],
  ["Cardiopatías", "personalCardiopatias"],
  ["Intervenciones quirúrgicas", "personalCirugias"],
  ["Colon irritable", "personalColonIrritable"],
  ["Epilepsia", "personalEpilepsia"],
  ["Prótesis metálicas", "personalProtesisMetalicas"],
] as const;

export const HABITOS_APARATOLOGIA = [
  ["¿Fuma?", "fuma"],
  ["¿Ingiere alcohol?", "alcohol"],
  ["¿Hace ejercicio físico?", "ejercicio"],
  ["¿Usa protector solar?", "protectorSolar"],
  ["¿Cuántas horas duerme?", "horasSueno"],
  ["¿Alimentos preferidos?", "alimentosPreferidos"],
  ["¿Cuánta agua toma al día?", "aguaDia"],
  ["¿Come sus comidas a tiempo?", "comidasHorario"],
] as const;

export const FichaAparatologiaDatosSchema = z.object({
  tratamientoComprado: z.string().trim().max(2000).optional(),
  zonasATratar: z.string().trim().max(2000).optional(),
  problemaEstetico: z.string().trim().max(2000).optional(),
  tratamientosPrevios: z.string().trim().max(3000).optional(),
  familiaHipertension: z.string().trim().max(1000).optional(),
  familiaCancer: z.string().trim().max(1000).optional(),
  familiaDiabetes: z.string().trim().max(1000).optional(),
  familiaOtros: z.string().trim().max(2000).optional(),
  personalHipertension: z.string().trim().max(1000).optional(),
  personalCancer: z.string().trim().max(1000).optional(),
  personalDiabetes: z.string().trim().max(1000).optional(),
  personalVih: z.string().trim().max(1000).optional(),
  personalAlergias: z.string().trim().max(2000).optional(),
  personalMarcapasos: z.string().trim().max(1000).optional(),
  personalCardiopatias: z.string().trim().max(1000).optional(),
  personalCirugias: z.string().trim().max(2000).optional(),
  personalColonIrritable: z.string().trim().max(1000).optional(),
  personalEpilepsia: z.string().trim().max(1000).optional(),
  personalProtesisMetalicas: z.string().trim().max(1000).optional(),
  fechaUltimaMenstruacion: z.string().max(10).refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Escribe una fecha válida.").optional(),
  menopausia: z.enum(["", "si", "no"]).optional(),
  anticonceptivos: z.string().trim().max(1000).optional(),
  embarazada: z.enum(["", "si", "no"]).optional(),
  fuma: z.string().trim().max(1000).optional(),
  alcohol: z.string().trim().max(1000).optional(),
  ejercicio: z.string().trim().max(1000).optional(),
  protectorSolar: z.string().trim().max(1000).optional(),
  horasSueno: z.string().trim().max(1000).optional(),
  alimentosPreferidos: z.string().trim().max(1000).optional(),
  aguaDia: z.string().trim().max(1000).optional(),
  comidasHorario: z.string().trim().max(1000).optional(),
  peso: z.string().trim().refine((v) => !v || (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 400), "El peso debe estar entre 0 y 400 kg.").optional(),
  estatura: z.string().trim().refine((v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 30 && Number(v) <= 250), "La estatura debe estar entre 30 y 250 cm.").optional(),
  observacionesFisicas: z.string().trim().max(2000).optional(),
  objetivosTratamiento: z.string().trim().max(3000).optional(),
});

export const FichaAparatologiaInputSchema = FichaAparatologiaDatosSchema.extend({
  pacienteId: z.coerce.number().int().positive(),
});

export type FichaAparatologiaDatos = z.infer<typeof FichaAparatologiaDatosSchema>;

import { z } from "zod";

export const OBJETIVO_NUTRICIONAL = ["perder_peso", "ganancia_muscular", "enfermedad", "acne", "rosacea", "otros"] as const;

export const OBJETIVOS_NUTRICIONALES = [
  { value: "perder_peso", label: "Perder peso" },
  { value: "ganancia_muscular", label: "Ganancia muscular" },
  { value: "enfermedad", label: "Enfermedad" },
  { value: "acne", label: "Acné" },
  { value: "rosacea", label: "Rosácea" },
  { value: "otros", label: "Otros" },
] as const;

const texto = z.string().trim().max(5000).optional();
const peso = z
  .string()
  .trim()
  .refine((v) => !v || (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 400), "El peso debe estar entre 0 y 400 kg.")
  .optional();
const talla = z
  .string()
  .trim()
  .refine((v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0.3 && Number(v) <= 2.5), "La talla debe estar entre 0,3 y 2,5 m.")
  .optional();

export const FichaNutricionalDatosSchema = z.object({
  motivoConsulta: texto,
  objetivos: z.array(z.enum(OBJETIVO_NUTRICIONAL)).default([]),
  objetivoOtros: texto,
  pesoKg: peso,
  tallaM: talla,
  pesoHabitual: peso,
  pesoIdeal: peso,
  diagnosticoNutricional: texto,
  objetivoNutricional: texto,
  planLunes: texto,
  planMartes: texto,
  planMiercoles: texto,
  planJueves: texto,
  planViernes: texto,
  planSabado: texto,
  planDomingo: texto,
  recomendacionesGenerales: texto,
  recomendacionesEspecificas: texto,
  recomendacionesSnacks: texto,
});

export const FichaNutricionalInputSchema = FichaNutricionalDatosSchema.extend({
  pacienteId: z.coerce.number().int().positive(),
});

export type FichaNutricionalDatos = z.infer<typeof FichaNutricionalDatosSchema>;

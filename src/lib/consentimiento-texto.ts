/** Utilidades puras (sirven en el servidor y en el navegador) de los consentimientos informados. */

export const TIPOS_CONSENTIMIENTO = [
  { v: "datos", l: "Tratamiento de datos personales" },
  { v: "atencion", l: "Atención en salud" },
  { v: "procedimiento", l: "Procedimiento" },
  { v: "imagenes", l: "Registro fotográfico" },
  { v: "difusion", l: "Mostrar y publicar resultados" },
  { v: "retiro", l: "Retiro voluntario" },
] as const;

export const nombreTipo = (v: string) => TIPOS_CONSENTIMIENTO.find((t) => t.v === v)?.l ?? v;

export type VariablesTexto = { paciente: string; documento: string; clinica: string; procedimiento?: string; fecha: string; profesional?: string | null };

/** Reemplaza {{paciente}}, {{documento}}, {{clinica}}, {{procedimiento}}, {{profesional}} y {{fecha}}. */
export function renderizarTexto(texto: string, v: VariablesTexto) {
  const valores: Record<string, string> = {
    paciente: v.paciente,
    documento: v.documento,
    clinica: v.clinica,
    procedimiento: v.procedimiento?.trim() || "________________",
    fecha: v.fecha,
    profesional: v.profesional?.trim() || "________________",
  };
  return texto.replace(/\{\{(\w+)\}\}/g, (todo, k: string) => valores[k] ?? todo);
}

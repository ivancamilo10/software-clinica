/**
 * Lo que la ley pide en la identificación de la historia clínica (Resolución 1995 de 1999, art. 9) y los datos
 * que usa la interoperabilidad (Resolución 866 de 2021). Una sola lista para la pantalla, el PDF y los avisos.
 */
import type { Paciente } from "@/db/schema";
import { edad, fmtFecha } from "./fechas";

/** Tipos de documento de identidad. */
export const TIPOS_DOCUMENTO = [
  { v: "CC", l: "Cédula de ciudadanía" },
  { v: "TI", l: "Tarjeta de identidad" },
  { v: "RC", l: "Registro civil" },
  { v: "CE", l: "Cédula de extranjería" },
  { v: "PT", l: "Permiso por protección temporal" },
  { v: "PE", l: "Permiso especial de permanencia" },
  { v: "PA", l: "Pasaporte" },
  { v: "CD", l: "Carné diplomático" },
  { v: "SC", l: "Salvoconducto" },
  { v: "CN", l: "Certificado de nacido vivo" },
] as const;
export const CODIGOS_DOCUMENTO = TIPOS_DOCUMENTO.map((t) => t.v) as [string, ...string[]];

/** `rips`: código de tipo de usuario; se confirma con el validador del Ministerio al radicar. */
export const REGIMENES = [
  { v: "particular", l: "Particular", rips: "12" },
  { v: "contributivo_cotizante", l: "Contributivo, cotizante", rips: "01" },
  { v: "contributivo_beneficiario", l: "Contributivo, beneficiario", rips: "02" },
  { v: "subsidiado", l: "Subsidiado", rips: "04" },
  { v: "especial", l: "Especial o de excepción", rips: "06" },
  { v: "prepagada", l: "Medicina prepagada o póliza", rips: "11" },
  { v: "no_afiliado", l: "No afiliado", rips: "05" },
] as const;
export const ESTADOS_CIVILES = [
  { v: "soltero", l: "Soltero(a)" },
  { v: "casado", l: "Casado(a)" },
  { v: "union_libre", l: "Unión libre" },
  { v: "separado", l: "Separado(a)" },
  { v: "viudo", l: "Viudo(a)" },
] as const;
export const ZONAS_RESIDENCIA = [
  { v: "urbana", l: "Urbana" },
  { v: "rural", l: "Rural" },
] as const;
export const IDENTIDADES_GENERO = [
  { v: "femenino", l: "Femenino" },
  { v: "masculino", l: "Masculino" },
  { v: "transgenero", l: "Transgénero" },
  { v: "no_binario", l: "No binario" },
  { v: "no_declara", l: "Prefiere no decirlo" },
] as const;
export const ETNIAS = [
  { v: "ninguna", l: "Ninguna" },
  { v: "indigena", l: "Indígena" },
  { v: "rrom", l: "Rrom (gitano)" },
  { v: "raizal", l: "Raizal" },
  { v: "palenquero", l: "Palenquero" },
  { v: "afrocolombiano", l: "Negro, afrocolombiano" },
] as const;
export const DISCAPACIDADES = [
  { v: "ninguna", l: "Ninguna" },
  { v: "fisica", l: "Física" },
  { v: "visual", l: "Visual" },
  { v: "auditiva", l: "Auditiva" },
  { v: "intelectual", l: "Intelectual" },
  { v: "psicosocial", l: "Psicosocial" },
  { v: "multiple", l: "Múltiple" },
] as const;

type Lista = readonly { v: string; l: string }[];
export const codigos = (l: Lista) => l.map((x) => x.v) as [string, ...string[]];
const nombre = (l: Lista, v: string | null) => l.find((x) => x.v === v)?.l ?? null;
export const sexoLegible = (s: string | null) => (s === "F" ? "Femenino" : s === "M" ? "Masculino" : s === "O" ? "Indeterminado o intersexual" : null);

/** Identificación completa del usuario, en el orden de la norma. Un valor vacío se muestra como «Sin dato», no se oculta. */
export function identificacion(p: Paciente, cobertura: string | null): [string, string | null][] {
  return [
    ["Documento", `${nombre(TIPOS_DOCUMENTO, p.tipoDocumento) ?? p.tipoDocumento} ${p.documento}`],
    ["Fecha de nacimiento", p.fechaNacimiento && fmtFecha(new Date(`${p.fechaNacimiento}T12:00:00-05:00`))],
    ["Edad", p.fechaNacimiento && `${edad(p.fechaNacimiento)} años`],
    ["Sexo", sexoLegible(p.sexo)],
    ["Estado civil", nombre(ESTADOS_CIVILES, p.estadoCivil)],
    ["Ocupación", p.ocupacion],
    ["Dirección", p.direccion],
    ["Lugar de residencia", p.municipio && [p.municipio, p.zona && `zona ${p.zona}`].filter(Boolean).join(", ")],
    ["Teléfono", p.telefono],
    ["Aseguradora", cobertura ?? (p.regimen === "particular" ? "Ninguna (particular)" : null)],
    ["Tipo de vinculación", nombre(REGIMENES, p.regimen)],
    ["Responsable", p.emergenciaNombre && [p.emergenciaNombre, p.emergenciaParentesco, p.emergenciaTelefono].filter(Boolean).join(", ")],
    ["Grupo sanguíneo", p.grupoSanguineo],
    ...([
      ["N.º de afiliado", p.numeroAfiliado],
      ["Identidad de género", nombre(IDENTIDADES_GENERO, p.identidadGenero)],
      ["Pertenencia étnica", nombre(ETNIAS, p.etnia)],
      ["Discapacidad", nombre(DISCAPACIDADES, p.discapacidad)],
    ] as [string, string | null][]).filter(([, v]) => v), // opcionales: sólo si la persona los informó
  ];
}

/** «Ninguna conocida» o «Niega» es un dato, no una alarma: no se pinta de rojo. */
export const sinAlergias = (a: string | null | undefined) => /^\s*(ningun[ao]|niega|no (conoce|conocid[ao]s?|refiere|tiene|presenta)|sin alergias)\b/i.test(a ?? "") && !/\b(pero|excepto|salvo)\b/i.test(a ?? "");

/** Datos obligatorios de identificación que faltan en la ficha. */
export function datosFaltantes(p: Paciente, cobertura: string | null) {
  return identificacion(p, cobertura)
    .filter(([k, v]) => !v && !["Edad", "Grupo sanguíneo"].includes(k))
    .map(([k]) => k.toLowerCase());
}

/**
 * Importar pacientes desde Excel: qué columnas se entienden y cómo se lee cada dato. Sin dependencias del servidor:
 * la pantalla revisa con estas mismas reglas y el servidor las vuelve a aplicar antes de guardar.
 */
import { CODIGOS_DOCUMENTO } from "./hc-legal";

export const CAMPOS = [
  { k: "nombreCompleto", l: "Nombre completo", alias: ["nombre completo", "nombres y apellidos", "nombre y apellido", "nombre y apellidos", "paciente", "cliente", "nombre paciente", "nombre del paciente", "nombre cliente", "nombre del cliente"] },
  { k: "nombres", l: "Nombres", alias: ["nombres", "nombre", "primer nombre"] },
  { k: "apellidos", l: "Apellidos", alias: ["apellidos", "apellido", "apellido paterno", "primer apellido"] },
  { k: "segundoApellido", l: "Segundo apellido", alias: ["segundo apellido", "apellido materno"] },
  { k: "tipoDocumento", l: "Tipo de documento", alias: ["tipo de documento", "tipo documento", "tipo doc", "tipo id", "tipo identificacion", "tipo de identificacion"] },
  { k: "documento", l: "Documento", alias: ["documento", "numero de documento", "numero documento", "nro documento", "no documento", "cedula", "cc", "identificacion", "numero de identificacion", "numero identificacion", "n identificacion", "doc", "rut", "dni", "id"] },
  { k: "telefono", l: "Celular", alias: ["celular", "telefono", "movil", "whatsapp", "telefono 1", "tel 1", "telefono celular", "numero de celular", "tel", "contacto"] },
  { k: "email", l: "Correo", alias: ["correo", "email", "e mail", "mail", "correo electronico"] },
  { k: "fechaNacimiento", l: "Fecha de nacimiento", alias: ["fecha de nacimiento", "fecha nacimiento", "nacimiento", "f nacimiento", "cumpleanos"] },
  { k: "sexo", l: "Sexo", alias: ["sexo", "genero"] },
  { k: "direccion", l: "Dirección", alias: ["direccion", "domicilio", "direccion de residencia"] },
  { k: "municipio", l: "Ciudad", alias: ["ciudad", "municipio", "comuna"] },
  { k: "ocupacion", l: "Ocupación", alias: ["ocupacion", "profesion", "actividad"] },
  { k: "saldo", l: "Saldo a favor", alias: ["saldo a favor", "saldo favor", "abono", "abonos", "anticipo", "credito", "a favor"] },
  { k: "deuda", l: "Deuda", alias: ["deuda", "saldo pendiente", "debe", "por pagar", "saldo en contra", "pendiente", "por cobrar", "cartera"] },
  { k: "ultimaAtencion", l: "Última visita", alias: ["ultima visita", "ultima atencion", "ultima cita", "ultima reserva", "fecha ultima cita", "fecha ultima visita"] },
  { k: "alergias", l: "Alergias", alias: ["alergias", "alergia"] },
  { k: "antecedentes", l: "Antecedentes", alias: ["antecedentes", "antecedentes medicos"] },
] as const;
export type Campo = (typeof CAMPOS)[number]["k"];
export type Fila = Partial<Record<Campo, string>>;
/** Cuántas filas viajan en cada envío. */
export const POR_LOTE = 200;

export const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A qué dato corresponde cada columna. «Saldo» a secas no se adivina: puede ser a favor o en contra. */
export function detectar(titulos: string[]): (Campo | "")[] {
  const usados = new Set<Campo>();
  return titulos.map((t) => {
    const c = CAMPOS.find((x) => !usados.has(x.k) && (x.alias as readonly string[]).includes(plano(t)));
    if (c) usados.add(c.k);
    return c?.k ?? "";
  });
}

/** La fila de títulos: la primera con al menos dos columnas conocidas (los reportes suelen traer un encabezado antes). */
export function filaTitulos(filas: string[][]) {
  const i = filas.slice(0, 15).findIndex((f) => detectar(f).filter(Boolean).length >= 2);
  return i < 0 ? 0 : i;
}

/** Cualquier celda de Excel como texto. Las fechas llegan en UTC. */
export const celda = (v: unknown) => (v == null ? "" : v instanceof Date ? (isNaN(+v) ? "" : v.toISOString().slice(0, 10)) : String(v).trim());

const real = (a: number, m: number, d: number) => {
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? f.toISOString().slice(0, 10) : null;
};
/** Día primero, como se escribe en Colombia. También entiende el número con que Excel guarda las fechas. */
export function leerFecha(t: string): string | null {
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (m) return real(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t);
  if (m) return real(+m[3], +m[2], +m[1]);
  if (/^\d{4,5}(\.\d+)?$/.test(t)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86_400_000).toISOString().slice(0, 10);
  return null;
}

/** "$ 1.250.000", "1,250,000", "1250000.50" → número. null si no se entiende. */
export function leerDinero(t: string): number | null {
  const s = t.replace(/cop|[$\s\u00a0]/gi, "");
  if (!s || s === "-") return 0;
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  const ultimo = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  if (ultimo < 0) return Number(s);
  const signos = new Set(s.match(/[.,]/g));
  const cola = s.length - ultimo - 1;
  // Es decimal si hay dos signos distintos, o uno solo que no separa grupos de tres.
  const decimal = signos.size === 2 || (cola !== 3 && s.match(/[.,]/g)!.length === 1);
  const n = decimal ? Number(`${s.slice(0, ultimo).replace(/[.,]/g, "")}.${s.slice(ultimo + 1)}`) : Number(s.replace(/[.,]/g, ""));
  return isNaN(n) ? null : n;
}

const TIPOS: Record<string, string> = { "cedula de ciudadania": "CC", cedula: "CC", "tarjeta de identidad": "TI", "registro civil": "RC", "cedula de extranjeria": "CE", pasaporte: "PA", ppt: "PT", "permiso por proteccion temporal": "PT", pep: "PE" };

function separarNombre(t: string): [string, string] {
  if (t.includes(",")) {
    const [a, n] = t.split(",").map((x) => x.trim());
    return [n, a];
  }
  const p = t.split(/\s+/);
  const n = p.length <= 3 ? 1 : 2; // Ana Pérez Gómez → Ana; Ana María Pérez Gómez → Ana María
  return [p.slice(0, n).join(" "), p.slice(n).join(" ")];
}

export type Datos = {
  nombres: string;
  apellidos: string;
  tipoDocumento: string;
  documento: string;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: string | null;
  sexo: string | null;
  direccion: string | null;
  municipio: string | null;
  ocupacion: string | null;
  alergias: string | null;
  antecedentes: string | null;
  ultimaAtencion: string | null;
  saldo: number;
  deuda: number;
};
export type Revision = { datos: Datos; errores: Partial<Record<Campo, string>> };

export function revisar(f: Fila, hoy: string): Revision {
  const v = (k: Campo) => (f[k] ?? "").replace(/\s+/g, " ").trim();
  const errores: Revision["errores"] = {};
  let nombres = v("nombres");
  let apellidos = [v("apellidos"), v("segundoApellido")].filter(Boolean).join(" ");
  if (v("nombreCompleto") && !(nombres && apellidos)) [nombres, apellidos] = separarNombre(v("nombreCompleto"));
  else if (nombres && !apellidos) [nombres, apellidos] = separarNombre(nombres); // columna «Nombre» con todo junto
  if (nombres.length < 2) errores.nombres = "falta el nombre";
  else if (nombres.length > 80) errores.nombres = "nombre muy largo";
  if (apellidos.length < 2) errores.apellidos = "falta el apellido";
  else if (apellidos.length > 80) errores.apellidos = "apellido muy largo";

  let tipoDocumento = (TIPOS[plano(v("tipoDocumento"))] ?? v("tipoDocumento").replace(/\./g, "").toUpperCase()) || "CC";
  let documento = v("documento").toUpperCase();
  const conTipo = /^([A-Z]{2})[\s.:-]+(?=.*\d)/.exec(documento);
  if (conTipo && CODIGOS_DOCUMENTO.includes(conTipo[1])) {
    if (!v("tipoDocumento")) tipoDocumento = conTipo[1];
    documento = documento.slice(conTipo[0].length);
  }
  documento = documento.replace(/[.,\s]/g, "");
  if (!CODIGOS_DOCUMENTO.includes(tipoDocumento)) errores.tipoDocumento = "usa CC, TI, CE, PA, RC o PT";
  if (!documento) errores.documento = "falta el documento";
  else if (!/^[A-Z0-9-]{4,30}$/.test(documento)) errores.documento = "sólo números, letras o guion";

  const fecha = (k: "fechaNacimiento" | "ultimaAtencion") => {
    if (!v(k)) return null;
    const d = leerFecha(v(k));
    if (!d || d > hoy || d < "1900-01-01") errores[k] = d && d > hoy ? "la fecha está en el futuro" : "escríbela como 17/04/1988";
    return d;
  };
  const dinero = (k: "saldo" | "deuda") => {
    const n = leerDinero(v(k));
    if (n === null || n > 100_000_000) errores[k] = "valor no válido";
    else if (n < 0) errores[k] = "no puede ser negativo";
    return n ?? 0;
  };
  const texto = (k: Campo, max: number) => {
    if (v(k).length > max) errores[k] = `máximo ${max} letras`;
    return v(k) || null;
  };
  const email = v("email").toLowerCase() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errores.email = "correo no válido";
  const s = plano(v("sexo"));
  return {
    datos: {
      nombres,
      apellidos,
      tipoDocumento,
      documento,
      telefono: texto("telefono", 30),
      email: email && email.length <= 120 ? email : ((email && (errores.email = "correo muy largo")), null),
      fechaNacimiento: fecha("fechaNacimiento"),
      sexo: /^(f|femenino|mujer)$/.test(s) ? "F" : /^(m|masculino|hombre)$/.test(s) ? "M" : null,
      direccion: texto("direccion", 200),
      municipio: texto("municipio", 80),
      ocupacion: texto("ocupacion", 80),
      alergias: texto("alergias", 500),
      antecedentes: texto("antecedentes", 2000),
      ultimaAtencion: fecha("ultimaAtencion"),
      saldo: dinero("saldo"),
      deuda: dinero("deuda"),
    },
    errores,
  };
}

/** Si un CSV se abre y se guarda desde Excel, cada fila queda entera en una sola celda. Aquí se vuelve a separar. */
export const separarFilas = (filas: string[][]) => (filas.length > 1 && filas.every((f) => f.filter(Boolean).length === 1) && filas[0].join("").split(/[,;]/).length > 2 ? leerCSV(filas.map((f) => f.join("")).join("\n")) : filas);

/** CSV separado por coma, punto y coma o tabulación, con comillas. */
export function leerCSV(texto: string): string[][] {
  const t = texto.replace(/^\ufeff/, "");
  const primera = t.slice(0, t.search(/\r?\n|$/));
  const sep = [";", "\t", ","].reduce((a, b) => (primera.split(b).length > primera.split(a).length ? b : a));
  const filas: string[][] = [[]];
  let campo = "";
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') campo += t[++i];
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep || c === "\n") {
      filas.at(-1)!.push(campo.replace(/\r$/, "").trim());
      campo = "";
      if (c === "\n") filas.push([]);
    } else campo += c;
  }
  filas.at(-1)!.push(campo.replace(/\r$/, "").trim());
  return filas.filter((f) => f.some(Boolean));
}

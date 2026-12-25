/** Lo que comparten las funciones del agente: permisos, a qué paciente o servicio se refiere la frase y cómo se escribe una fecha. */
import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizar } from "./asistente-nlu";
import type { UsuarioSesion } from "./auth";
import { posiblesNombres, serviciosEn, type Memoria, type Orden, type Respuesta } from "./ayudante-nlu";
import { buscarPacientes, pacientePorId, type PacienteEncontrado } from "./buscar-actions";
import { filas } from "./facturacion";
import { fmtDiaISO, hoyISO, sumarDias } from "./fechas";
import { MODULO_DE, puede, type Permiso } from "./permisos";
import { moduloActivo } from "./plan";
import { corregir, dudosas, nombreParecido } from "./ortografia";
import type { SedeBasica } from "./sede";
import { normalizarCelular } from "./telefono";

const { servicios } = schema;

export const MAX = 8;
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export const primero = (nombre: string) => nombre.split(" ")[0];
export const permitido = (u: UsuarioSesion, p: Permiso) => puede(u.rol, p) && (!MODULO_DE[p] || moduloActivo(MODULO_DE[p]));
export const enlaceWa = (telefono: string | null | undefined, texto: string) => {
  const c = normalizarCelular(telefono);
  return c ? `https://wa.me/${c}?text=${encodeURIComponent(texto)}` : undefined;
};
/** "hoy", "mañana" o "el viernes, 26 de diciembre". */
export const elDia = (f: string) => (f === hoyISO() ? "hoy" : f === sumarDias(hoyISO(), 1) ? "mañana" : `el ${fmtDiaISO(f).toLocaleLowerCase("es")}`);

export type Contexto = { u: UsuarioSesion; sede: SedeBasica; frase: string; original?: string; memoria?: Memoria };

/** Palabras de la frase que existen como nombre, apellido o documento de algún paciente. */
export async function nombresEnBase(palabras: string[]) {
  if (!palabras.length) return [];
  const r = await db.execute(sql`
    select v.w from (values ${sql.join(palabras.slice(0, 40).map((w) => sql`(${w}::text)`), sql`, `)}) v(w)
    where exists (select 1 from pacientes p where p.documento = v.w
      or ' ' || translate(lower(p.nombres || ' ' || p.apellidos), 'áéíóúüñ', 'aeiouun') || ' ' like '% ' || v.w || ' %')`);
  return filas<{ w: string }>(r).map((x) => x.w);
}

/** Nombres y apellidos distintos que hay en la base, para reconocer uno mal escrito. */
async function nombresDeLaBase() {
  const r = await db.execute(sql`select distinct unnest(string_to_array(translate(lower(nombres || ' ' || apellidos), 'áéíóúüñ', 'aeiouun'), ' ')) as w from pacientes where archivado_en is null`);
  return filas<{ w: string }>(r).map((x) => x.w).filter((w) => w.length >= 3);
}

/** Lo escrito, con las faltas arregladas: primero las palabras de uso diario y luego los nombres de pacientes. */
export async function entender(frase: string) {
  const lista = (await db.select({ nombre: servicios.nombre }).from(servicios).where(eq(servicios.activo, true))).map((s) => s.nombre);
  const dudas = dudosas(frase, lista);
  if (!dudas.length) return corregir(frase, [], lista);
  const enBase = await nombresEnBase(dudas);
  const limpia = corregir(frase, enBase, lista);
  const sueltas = posiblesNombres(limpia).filter((w) => !/\d/.test(w) && !enBase.includes(w) && dudosas(w, lista).length);
  if (!sueltas.length) return limpia;
  const base = await nombresDeLaBase();
  const cambios = new Map(sueltas.map((w) => [w, nombreParecido(w, base, !enBase.length)] as const));
  return limpia.replace(/[\p{L}\p{M}]+/gu, (v) => cambios.get(normalizar(v)) ?? v);
}

/** ¿La orden habla de alguien en particular? «¿Cuántas le quedan?» se refiere a quien se venía hablando. */
export async function nombrado(c: Contexto, o: Orden) {
  if (o.pacienteId || o.paciente) return true;
  if (c.memoria?.pacienteId && /\b(le|la|lo|ella|el|su|sus)\b(?! (dia|semana|mes|equipo|lista|clinica|sede|servicio|agenda))/.test(normalizar(c.frase)) && !/\bquien/.test(normalizar(c.frase))) return true;
  return (await nombresEnBase(posiblesNombres(c.frase))).length > 0;
}

/** El paciente de la orden, o la respuesta que pide aclararlo. */
export async function resolverPaciente(c: Contexto, o: Orden, pregunta?: string): Promise<{ p: PacienteEncontrado } | { r: Respuesta }> {
  const res = await hallarPaciente(c, o, pregunta);
  if ("p" in res) c.memoria = { ...c.memoria, pacienteId: res.p.id };
  return res;
}

async function hallarPaciente({ u, sede, frase, memoria }: Contexto, o: Orden, pregunta = "¿De qué paciente? Escribe su nombre o documento."): Promise<{ p: PacienteEncontrado } | { r: Respuesta }> {
  if (o.pacienteId) {
    const p = await pacientePorId(o.pacienteId);
    return p ? { p } : { r: { texto: "Ese paciente ya no está.", error: true } };
  }
  const dichas = posiblesNombres(o.paciente ?? frase);
  // Si contestó sólo el nombre, vale aunque lo haya escrito a medias.
  const palabras = o.paciente ? dichas : await nombresEnBase(dichas);
  if (!palabras.length && !o.paciente && memoria?.pacienteId) {
    // Se sigue hablando del mismo, salvo que la frase traiga una palabra que podría ser otro nombre.
    const deServicios = normalizar((await serviciosDe(sede.id)).map((s) => s.nombre).join(" "));
    const seguido = await pacientePorId(memoria.pacienteId);
    // En «escríbele que su pedido llegó» el texto no nombra a nadie; en una tarea sí puede, salvo «llamarla», «pedirle».
    const delTexto = o.herramienta !== "tarea" || /[a-z]{2}r(la|lo|le)\b|\bell[ao]\b/.test(normalizar(frase)) ? posiblesNombres(o.texto ?? "") : [];
    if (seguido && dichas.every((w) => delTexto.includes(w) || deServicios.includes(w.slice(0, 5)))) return { p: seguido };
  }
  if (!palabras.length) return { r: { texto: pregunta, espera: { campo: "paciente", orden: { ...o, paciente: undefined } } } };
  let lista = await buscarPacientes(palabras.join(" "));
  if (!lista.length && palabras.length > 1) {
    const sueltas = (await Promise.all(palabras.map((w) => buscarPacientes(w)))).flat();
    lista = [...new Map(sueltas.map((x) => [x.id, x])).values()];
  }
  if (!lista.length) return { r: { texto: "No encontré a ese paciente. Escribe otro nombre, un apellido o el documento.", espera: { campo: "paciente", orden: { ...o, paciente: undefined } }, enlace: permitido(u, "editarPaciente") ? { href: "/pacientes/nuevo", label: "Registrar un paciente nuevo" } : undefined } };
  if (lista.length === 1) return { p: lista[0] };
  return {
    r: {
      texto: lista.length > MAX ? "Hay muchos con ese nombre. Elige uno o escribe el documento." : "¿Cuál de estos?",
      opciones: lista.slice(0, MAX).map((x) => ({ label: `${x.nombre} · ${x.documento}`, orden: { ...o, paciente: undefined, pacienteId: x.id } })),
      espera: { campo: "paciente", orden: { ...o, paciente: undefined } },
    },
  };
}

/** Servicios que alguien atiende en esta sede: no se ofrece lo que no tendría ninguna hora. */
export const serviciosDe = (sedeId: number) =>
  db
    .select({ id: servicios.id, nombre: servicios.nombre })
    .from(servicios)
    .where(
      and(
        eq(servicios.activo, true),
        sql`exists (select 1 from horarios h join profesionales pr on pr.id = h.profesional_id where h.sede_id = ${sedeId} and pr.activo and (${servicios.especialidadId} is null or pr.especialidad_id = ${servicios.especialidadId}))`,
      ),
    )
    .orderBy(asc(servicios.nombre));

export async function resolverServicio({ frase, sede }: Contexto, o: Orden, pregunta: string): Promise<{ s: { id: number; nombre: string } } | { r: Respuesta }> {
  const todos = await serviciosDe(sede.id);
  const fijo = o.servicioId ? todos.find((s) => s.id === o.servicioId) : undefined;
  if (fijo) return { s: fijo };
  const hallados = serviciosEn(o.servicio ?? frase, todos);
  if (hallados.length === 1) return { s: hallados[0] };
  const base = { ...o, servicio: undefined };
  return { r: { texto: pregunta, opciones: (hallados.length ? hallados : todos).slice(0, 14).map((s) => ({ label: s.nombre, orden: { ...base, servicioId: s.id } })), espera: { campo: "servicio", orden: base } } };
}

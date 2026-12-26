/** El agente avisa por la doctora: demoras, días sin consulta y los mensajes que salen solos. */
import "server-only";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { AUTOMATICO_INFO, MENSAJES, type Automatico } from "./automatizaciones-reglas";
import { elDia, enlaceWa, plural, primero, type Contexto } from "./ayudante-base";
import type { Accion, Fila, Orden, Respuesta } from "./ayudante-nlu";
import { encolar } from "./cola";
import { getConfig } from "./configuracion";
import { fmtDiaISO, fmtHora, hoyISO, rangoDia } from "./fechas";
import { modo } from "./modos";
import { whatsappListo } from "./puente";
import { normalizarCelular } from "./telefono";

const { turnos, pacientes, profesionales } = schema;
export type Aviso = Extract<Accion, { tipo: "avisar" }>;
type Tramo = { profesionalId: number; sedeId?: number; desde: string; hasta: string; horaDesde?: string; horaHasta?: string };

/** Citas por atender de un profesional en un tramo, con lo necesario para avisarles. */
export const citasEntre = (t: Tramo) =>
  db
    .select({ id: turnos.id, inicio: turnos.inicio, pacienteId: pacientes.id, nombre: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, telefono: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})`, canal: pacientes.canalRecordatorio, esPrueba: pacientes.esPrueba })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .where(
      and(
        eq(turnos.profesionalId, t.profesionalId),
        t.sedeId ? eq(turnos.sedeId, t.sedeId) : undefined,
        gte(turnos.inicio, rangoDia(t.desde).inicio),
        lt(turnos.inicio, rangoDia(t.hasta).fin),
        inArray(turnos.estado, ["pendiente", "confirmado"]),
        t.horaDesde ? sql`to_char(${turnos.inicio} at time zone 'America/Bogota', 'HH24:MI') < ${t.horaHasta} and to_char((${turnos.inicio} + ${turnos.duracion} * interval '1 minute') at time zone 'America/Bogota', 'HH24:MI') > ${t.horaDesde}` : undefined,
      ),
    )
    .orderBy(asc(turnos.inicio));
type Cita = Awaited<ReturnType<typeof citasEntre>>[number];

const CONSULTA = "la consulta de la Dra. Angélica Gnecco";
const enPalabras = (m: number) => (m === 60 ? "una hora" : m === 30 ? "media hora" : m === 90 ? "hora y media" : `${m} minutos`);
export const textoAviso = (a: Pick<Aviso, "motivo" | "minutos">, c: { nombre: string; inicio: Date }) =>
  a.motivo === "demora"
    ? `Hola ${primero(c.nombre)}, te escribimos de ${CONSULTA}. Hoy vamos con ${enPalabras(a.minutos ?? 30)} de retraso, así que puedes llegar un poco más tarde a tu cita de las ${fmtHora(c.inicio)}. Gracias por tu paciencia.`
    : `Hola ${primero(c.nombre)}, te escribimos de ${CONSULTA}. Tuvimos un cambio en la agenda y no podremos atenderte ${elDia(hoyISO(c.inicio))} a las ${fmtHora(c.inicio)}. Responde *cambiar mi cita* y te damos otra fecha. Disculpa la molestia.`;

/** Se vuelve a mirar al enviar: entre la pregunta y el «sí» alguien pudo cancelar. */
async function destinatarios(a: Aviso, sedeId: number) {
  const citas = await citasEntre({ ...a, sedeId: a.motivo === "demora" ? sedeId : undefined });
  const desde = Date.now() - (a.minutos ?? 0) * 60_000;
  return (a.motivo === "demora" ? citas.filter((c) => c.inicio.getTime() > desde) : citas.filter((c) => c.inicio.getTime() > Date.now())).map((c) => ({ ...c, celular: normalizarCelular(c.telefono), escribir: c.canal === "whatsapp" && !c.esPrueba && !!normalizarCelular(c.telefono) }));
}

/** Uno por cita: repetir el mismo aviso no lo manda dos veces. */
export async function enviarAvisos(a: Aviso, sedeId: number) {
  const van = (await destinatarios(a, sedeId)).filter((c) => c.escribir);
  let n = 0;
  for (const c of van)
    if (await encolar(`agente-${a.motivo}-${c.id}-${c.inicio.getTime() / 60_000}-${a.minutos ?? 0}`, { tipo: "wa_texto", telefono: c.celular!, pacienteId: c.pacienteId, texto: textoAviso(a, c), modulo: "recordatorios" })) n++;
  return { nuevos: n, repetidos: van.length - n };
}

/** De quién es la agenda: la de quien pregunta, la única que hay, o se pregunta. */
export async function deQuien(c: Contexto, o: Orden): Promise<{ pro: { id: number; nombre: string } } | { r: Respuesta }> {
  const pros = await db.select({ id: profesionales.id, nombre: profesionales.nombre }).from(profesionales).where(eq(profesionales.activo, true)).orderBy(asc(profesionales.nombre));
  const pro = pros.find((p) => p.id === (o.profesionalId ?? c.u.profesionalId)) ?? (pros.length === 1 ? pros[0] : undefined);
  return pro ? { pro } : { r: { texto: "¿La agenda de quién?", opciones: pros.slice(0, 12).map((p) => ({ label: p.nombre, orden: { ...o, profesionalId: p.id } })) } };
}

async function proponer(c: Contexto, a: Aviso, titulo: string, nadie: string): Promise<Respuesta> {
  const lista = await destinatarios(a, c.sede.id);
  if (!lista.length) return { texto: nadie, enlace: { href: `/agenda?fecha=${a.desde}`, label: "Ver la agenda" } };
  const van = lista.filter((x) => x.escribir);
  const listo = modo("whatsapp") !== "sin_configurar" && (await whatsappListo());
  const fila = (x: Cita & { escribir: boolean }): Fila => ({
    titulo: x.nombre,
    detalle: `${a.desde === a.hasta ? "" : `${fmtDiaISO(hoyISO(x.inicio))}, `}${fmtHora(x.inicio)}${x.escribir ? "" : ". No autorizó WhatsApp: hay que llamar"}`,
    valor: x.escribir ? undefined : (x.telefono ?? "Sin teléfono"),
    whatsapp: !listo && x.escribir ? enlaceWa(x.telefono, textoAviso(a, x)) : undefined,
  });
  const filas = lista.slice(0, 30).map(fila);
  if (!van.length) return { texto: "Ninguno autorizó que le escribamos por WhatsApp. Hay que llamarlos.", filas };
  if (!listo) return { texto: "El WhatsApp de la consulta no está conectado, así que no los puedo enviar yo. Toca el botón de cada uno: el mensaje ya va escrito.", filas };
  return { texto: `Así les diría: «${textoAviso(a, van[0])}»`, filas, confirmar: { titulo, lineas: [`${plural(van.length, "mensaje", "mensajes")} por WhatsApp`], boton: van.length === 1 ? "Enviar el mensaje" : `Enviar los ${van.length} mensajes`, accion: a } };
}

export async function demora(c: Contexto, o: Orden): Promise<Respuesta> {
  const q = await deQuien(c, o);
  if ("r" in q) return q.r;
  if (!o.minutos) return { texto: "¿Cuánto se demora?", opciones: [15, 30, 45, 60].map((m) => ({ label: m === 60 ? "Una hora" : `${m} minutos`, orden: { ...o, profesionalId: q.pro.id, minutos: m } })) };
  const hoy = hoyISO();
  return proponer(c, { tipo: "avisar", motivo: "demora", profesionalId: q.pro.id, desde: hoy, hasta: hoy, minutos: o.minutos }, `Avisar ${enPalabras(o.minutos)} de retraso`, "Hoy no queda nadie por atender: no hay a quién avisarle.");
}

export async function avisarCierre(c: Contexto, o: Orden): Promise<Respuesta> {
  if (!o.fecha) return { texto: "¿A los de qué día les aviso?", espera: { campo: "cuando", orden: o } };
  const q = await deQuien(c, o);
  if ("r" in q) return q.r;
  const conHoras = o.hora && o.horaHasta && o.hora < o.horaHasta;
  const hasta = o.hasta && o.hasta > o.fecha ? o.hasta : o.fecha;
  return proponer(c, { tipo: "avisar", motivo: "cierre", profesionalId: q.pro.id, desde: o.fecha, hasta, ...(conHoras && { horaDesde: o.hora, horaHasta: o.horaHasta }) }, "Avisar que hay que mover la cita", "No hay citas en ese tiempo: no hay a quién avisarle.");
}

export async function automatizar(c: Contexto, o: Orden): Promise<Respuesta> {
  const actual = await getConfig("automatizaciones");
  const enlace = { href: "/automatizaciones", label: "Ver todas las automatizaciones" };
  const todos = Object.keys(AUTOMATICO_INFO) as Automatico[];
  if (!o.automatico)
    return {
      texto: "Estos mensajes pueden salir solos. Toca el que quieras cambiar.",
      filas: todos.map((t) => ({ titulo: AUTOMATICO_INFO[t].titulo, detalle: AUTOMATICO_INFO[t].cuando, valor: actual[t] ? "Encendido" : "Apagado" })),
      opciones: todos.map((t) => ({ label: `${actual[t] ? "Apagar" : "Encender"}: ${AUTOMATICO_INFO[t].titulo.toLocaleLowerCase("es")}`, orden: { herramienta: "automatizar", automatico: t, encender: !actual[t] } })),
      enlace,
    };
  const info = AUTOMATICO_INFO[o.automatico];
  const encender = o.encender ?? !actual[o.automatico];
  if (actual[o.automatico] === encender) return { texto: `«${info.titulo}» ya está ${encender ? "encendido" : "apagado"}.`, enlace };
  return {
    texto: encender ? `Así quedaría: «${MENSAJES[o.automatico]("Laura")}»` : "Dejaría de enviarse. Lo puedes volver a encender cuando quieras.",
    confirmar: { titulo: info.titulo, lineas: [info.cuando], boton: encender ? "Encender" : "Apagar", accion: { tipo: "automatico", cual: o.automatico, encender } },
  };
}

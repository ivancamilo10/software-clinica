"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getURLFromRedirectError } from "next/dist/client/components/redirect";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { cambiarEstadoTurno, guardarPaciente } from "./actions";
import type { ActionState } from "./action-state";
import type { Automatico } from "./automatizaciones-reglas";
import { ejecutar, sugerencias } from "./ayudante";
import { citasEntre, enviarAvisos } from "./ayudante-avisos";
import { entender, nombresEnBase, permitido } from "./ayudante-base";
import { interpretar, modeloDelAyudante } from "./ayudante-modelo";
import { cortarPedidos, HERRAMIENTAS, leerAutomatico, leerContinuacion, leerDia, leerGasto, leerHora, leerMinutos, leerOrden, leerPacienteNuevo, leerRango, ocultarPersonas, pareceNombre, pideCatalogo, pideCriterioMedico, posiblesNombres, preguntaQuienEs, PRESENTACION, restaurarPersonas, unirPedidos, type Accion, type Orden, type Respuesta } from "./ayudante-nlu";
import { normalizar } from "./asistente-nlu";
import { getUsuarioActual, requerir } from "./auth";
import { DIAS, desdeInputLocal, diaSemana, hoyISO } from "./fechas";
import { pareceConsejoMedico } from "./ia-guardrail";
import { ErrorServicio } from "./modos";
import { procesarCola } from "./cola";
import { guardarConfig, leerConfig } from "./configuracion";
import { getManana } from "./manana";
import { fraseDelDia, frasePendiente } from "./manana-texto";
import { registrarEgreso } from "./caja-actions";
import { crearBloqueo } from "./disponibilidad-actions";
import { agregarEspera } from "./huecos-actions";
import { cerrarNota, crearNota } from "./notas-actions";
import { reservar } from "./reservas";
import { puedeOperarEnSede, requerirSede } from "./sede";

const AUTOMATICOS_CLAVES = ["inasistencias", "paquetes", "presupuestos", "saldos", "cumpleanos"] as const satisfies Automatico[];
const id = z.number().int().positive();
const fecha = z.iso.date();
const OrdenSchema = z.object({
  herramienta: z.enum(HERRAMIENTAS),
  paciente: z.string().max(200).optional(),
  pacienteId: id.optional(),
  servicio: z.string().max(200).optional(),
  servicioId: id.optional(),
  profesionalId: id.optional(),
  turnoId: id.optional(),
  fecha: fecha.optional(),
  hora: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  franja: z.enum(["manana", "tarde"]).optional(),
  texto: z.string().max(1500).optional(),
  mes: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  hasta: fecha.optional(),
  horaHasta: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  monto: z.number().positive().max(1_000_000_000).optional(),
  metodo: z.enum(["efectivo", "tarjeta", "transferencia"]).optional(),
  categoria: z.string().max(20).optional(),
  notaId: id.optional(),
  minutos: z.number().int().min(5).max(240).optional(),
  automatico: z.enum(AUTOMATICOS_CLAVES).optional(),
  encender: z.boolean().optional(),
  urgencia: z.boolean().optional(),
});
const memoria = z.object({ pacienteId: id.optional(), herramienta: z.enum(HERRAMIENTAS).optional() }).optional();
const Pedido = z.union([
  z.object({ orden: OrdenSchema, memoria }),
  z.object({ memoria, frase: z.string().trim().min(1).max(500), espera: z.object({ campo: z.enum(["paciente", "servicio", "texto", "cuando"]), orden: OrdenSchema }).optional() }),
]);
export type PedidoAyudante = z.input<typeof Pedido>;

const NO_CLINICO: Respuesta = { texto: "Eso lo decide la médica. Yo ayudo con citas, mensajes, cobros y tareas; no diagnostico ni recomiendo tratamientos." };

/** Botones del comienzo, según lo que puede hacer quien entra. */
export async function sugerenciasAyudante() {
  const u = await getUsuarioActual();
  if (!permitido(u, "clinico")) return { saludo: null, lista: sugerencias(u) };
  const { dia, pendientes } = await getManana(u, (await requerirSede()).id);
  return { saludo: `${fraseDelDia(dia)} ${pendientes.length ? (pendientes.length === 1 ? `${frasePendiente(pendientes[0])}.` : `Hay ${pendientes.length} asuntos por revisar.`) : ""}`.trim(), lista: sugerencias(u) };
}

/** Un mensaje con varios pedidos: se resuelven en orden, cada uno sabiendo de quién se habló en el anterior, y se confirman juntos. */
async function varios(original: string, antes: z.infer<typeof memoria>): Promise<Respuesta | null> {
  const trozos = cortarPedidos(original);
  if (trozos.length < 2) return null;
  const frases = await Promise.all(trozos.map((t) => entender(t.texto)));
  const pedidos = unirPedidos(trozos.map((t, i) => ({ ...t, frase: frases[i] || t.texto })), hoyISO());
  if (pedidos.length < 2) return null;
  const partes: Respuesta[] = [];
  const porHacer: NonNullable<Respuesta["confirmar"]>[] = [];
  const dudas: { frase: string; r: Respuesta }[] = [];
  let mem = antes;
  for (const p of pedidos) {
    const r = await pedirAyudante({ frase: p, memoria: mem });
    mem = { ...mem, ...r.memoria };
    if (r.confirmar) {
      porHacer.push(r.confirmar);
      if (r.filas) partes.push({ texto: r.texto, filas: r.filas });
    } else if (r.espera || r.opciones?.some((x) => x.orden.herramienta === r.memoria?.herramienta)) dudas.push({ frase: p, r });
    else partes.push(r);
  }
  const acciones = porHacer.flatMap((c) => (c.accion.tipo === "lote" ? [] : [c.accion]));
  if (!acciones.length) {
    const otra = dudas.length > 1 ? ` Después me repites: ${dudas.slice(1).map((d) => `«${d.frase}»`).join(", ")}.` : "";
    return { texto: `Van ${pedidos.length} cosas.${otra}`, partes: [...partes, ...dudas.slice(0, 1).map((d) => d.r)], espera: dudas[0]?.r.espera, memoria: mem };
  }
  return {
    texto: dudas.length ? `Entendí ${pedidos.length} cosas. Empiezo por lo que ya está claro y luego te pregunto lo que falta.` : `Entendí ${pedidos.length} cosas.`,
    partes,
    memoria: mem,
    confirmar: {
      titulo: acciones.length === 1 ? porHacer[0].titulo : `Hacer estas ${acciones.length} cosas`,
      lineas: acciones.length === 1 ? porHacer[0].lineas : porHacer.map((c, i) => `${i + 1}. ${c.boton}: ${[c.titulo, ...c.lineas].join(", ")}`),
      boton: acciones.length === 1 ? porHacer[0].boton : "Hacer todo",
      accion: { tipo: "lote", acciones, despues: dudas.map((d) => d.frase).join("\n").slice(0, 500) || undefined },
    },
  };
}

export async function pedirAyudante(entrada: PedidoAyudante): Promise<Respuesta> {
  const u = await getUsuarioActual();
  const sede = await requerirSede();
  const d = Pedido.safeParse(entrada);
  if (!d.success) return { texto: "Escribe un pedido de hasta 500 letras.", error: true };
  try {
    if ("orden" in d.data) return (await ejecutar({ u, sede, frase: "", memoria: d.data.memoria }, d.data.orden)) ?? { texto: "No pude con eso.", error: true };

    const { frase: original, espera } = d.data;
    const juntos = !espera && (await varios(original, d.data.memoria));
    if (juntos) return juntos;
    // «ajendale una sita a laura gomes»: se arregla antes de buscar la orden y el paciente. Lo que se guarda conserva lo que escribieron.
    const frase = (await entender(original)) || original;
    const c = { u, sede, frase, original, memoria: d.data.memoria };
    const hoy = hoyISO();
    if (preguntaQuienEs(frase)) return { texto: `${PRESENTACION} Te ayudo con las citas, los pacientes, los cobros, los productos y los mensajes. ¿Qué necesitas?`, opciones: sugerencias(u).slice(0, 4), memoria: d.data.memoria };
    if (pideCriterioMedico(frase)) return NO_CLINICO;
    if (pideCatalogo(frase)) return (await ejecutar(c, { herramienta: "catalogo" }))!;
    if (espera && /^(no( gracias)?|nada|olvidalo|dejalo( asi)?|dejar(lo)? asi|salir|volver|mejor no|cancelar)[\s.!]*$/.test(normalizar(frase))) return { texto: "Listo, lo dejamos así. ¿Algo más?", memoria: d.data.memoria };
    const propia = leerOrden(frase, hoy, original) ?? (espera ? null : leerContinuacion(frase, d.data.memoria?.herramienta, hoy));
    // Lo que se le estaba preguntando, salvo que la persona cambie de tema.
    const dia = leerDia(frase, hoy);
    const hora = leerHora(frase);
    const responde =
      // Un gasto o un paciente nuevo se reconocen por sus datos: si no están y pidió otra cosa, cambió de tema.
      (espera?.campo === "texto" && !(propia && propia.herramienta !== espera.orden.herramienta && ((espera.orden.herramienta === "gasto" && !leerGasto(original).monto) || (espera.orden.herramienta === "nuevo_paciente" && !leerPacienteNuevo(original))))) ||
      (espera?.campo === "paciente" && !propia && pareceNombre(frase)) ||
      (espera?.campo === "servicio" && !propia && frase.split(/\s+/).length <= 8) ||
      (espera?.campo === "cuando" && (propia ? ["huecos", "agenda", "bloquear"].includes(propia.herramienta) : !!dia || !!hora || frase.split(/\s+/).length <= 3));
    if (espera && responde) {
      const o: Orden = { ...espera.orden };
      if (espera.campo === "texto") o.texto = original.charAt(0).toLocaleUpperCase("es") + original.slice(1);
      else if (o.herramienta === "bloquear" || o.herramienta === "avisar_cierre") Object.assign(o, leerRango(frase, hoy));
      else {
        if (dia) o.fecha = dia;
        if (hora) o.hora = hora;
        if (espera.campo === "paciente") o.paciente = frase;
        if (espera.campo === "servicio") o.servicio = frase;
        if (espera.campo === "cuando" && !dia && !hora) return { texto: "No entendí el día. Escribe, por ejemplo, «el viernes a las 3» o «15 de enero».", espera };
      }
      const r = await ejecutar(c, o);
      if (r) return r;
    }
    if (propia) {
      const r = await ejecutar(c, propia);
      if (r) return r;
    }
    const conIA = await preguntarAlModelo(c, hoy);
    if (conIA) return conIA;
    return (
      (await ejecutar(c, { herramienta: "ayuda" })) ?? {
        texto: /^\W*(hola|ayuda|menu|men[uú]|buen[oa]s|((en|con|a) )?qu[eé] (me )?(puedes|podr[ií]as|sabes))/i.test(frase) ? `Hola. ${PRESENTACION} Pídeme algo de la agenda, los pacientes, los cobros o los productos.` : "No entendí. Prueba con otras palabras o elige una de estas.",
        opciones: sugerencias(u),
      }
    );
  } catch (e) {
    if (e instanceof ErrorServicio) return { texto: `${e.message} Mientras tanto, estos pedidos funcionan sin IA.`, opciones: sugerencias(u), error: true };
    throw e;
  }
}

/** Sólo cuando las reglas no bastan. La frase sale sin nombres, documentos ni celulares; la respuesta se ejecuta aquí, con los permisos de siempre. */
async function preguntarAlModelo(c: Parameters<typeof ejecutar>[0], hoy: string): Promise<Respuesta | null> {
  if (!modeloDelAyudante() || c.frase.split(/\s+/).length < 2) return null;
  const { servicios } = schema;
  const [nombres, lista] = await Promise.all([nombresEnBase(posiblesNombres(c.frase)), db.select({ nombre: servicios.nombre }).from(servicios).where(eq(servicios.activo, true)).limit(40)]);
  const { oculto, claves } = ocultarPersonas(c.frase, nombres);
  const r = await interpretar({ frase: oculto, hoy, dia: DIAS[diaSemana(hoy)], servicios: lista.map((s) => s.nombre), usuarioId: c.u.id });
  const texto = r.texto ? restaurarPersonas(r.texto, claves) : undefined;
  if (texto && pareceConsejoMedico(texto)) return NO_CLINICO;
  if (r.herramienta === "redactar") return texto && permitido(c.u, "tareas") ? { texto: "Un borrador para empezar. Léelo y corrígelo antes de usarlo.", mensaje: { celular: null, texto } } : null;
  if (r.herramienta === "conversar") return texto ? { texto: texto.slice(0, 700), opciones: sugerencias(c.u).slice(0, 3) } : null;
  if (r.herramienta === "ninguna" || r.herramienta === "ayuda") return null;
  const o: Orden = { ...r, herramienta: r.herramienta, texto: texto?.slice(0, 1500), paciente: (r.paciente && restaurarPersonas(r.paciente, claves)) || undefined };
  if (o.herramienta === "tarea" || o.herramienta === "alerta") o.texto = o.texto?.slice(0, 300);
  // Valores, fechas y documentos salen de lo que escribió la persona, no de lo que entendió el modelo.
  if (o.herramienta === "gasto") Object.assign(o, leerGasto(c.original ?? c.frase));
  if (o.herramienta === "bloquear" || o.herramienta === "avisar_cierre") Object.assign(o, leerRango(c.frase, hoy));
  if (o.herramienta === "demora") o.minutos = leerMinutos(c.frase);
  if (o.herramienta === "automatizar") Object.assign(o, leerAutomatico(c.frase));
  if (o.herramienta === "agendar" && /\b(urgen|emergencia)/.test(normalizar(c.frase))) o.urgencia = true;
  if (o.herramienta === "nuevo_paciente") delete o.texto;
  return ejecutar(c, o);
}

const hhmm = z.string().regex(/^\d{2}:\d{2}$/).optional();
const Sola = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("cita"), pacienteId: id, servicioId: id.optional(), profesionalId: id, inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), reprogramar: id.optional(), urgencia: z.boolean().optional() }),
  z.object({ tipo: z.literal("estado"), turnoId: id, estado: z.enum(["en_sala", "confirmado", "cancelado", "ausente"]) }),
  z.object({ tipo: z.literal("tarea"), pacienteId: id, texto: z.string().min(3).max(300), para: fecha.optional() }),
  z.object({ tipo: z.literal("alerta"), pacienteId: id, texto: z.string().min(3).max(300) }),
  z.object({ tipo: z.literal("hecha"), notaId: id }),
  z.object({ tipo: z.literal("espera"), pacienteId: id, servicioId: id.optional(), nota: z.string().max(200).optional() }),
  z.object({ tipo: z.literal("gasto"), concepto: z.string().min(3).max(160), monto: z.number().positive(), metodo: z.enum(["efectivo", "tarjeta", "transferencia"]), categoria: z.string().max(20) }),
  z.object({ tipo: z.literal("bloqueo"), profesionalId: id, desde: fecha, hasta: fecha, horaDesde: z.string().optional(), horaHasta: z.string().optional(), motivo: z.string().max(160) }),
  z.object({ tipo: z.literal("paciente"), nombres: z.string().max(80), apellidos: z.string().max(80), tipoDocumento: z.string().max(4), documento: z.string().max(30), telefono: z.string().max(30).optional() }),
  z.object({ tipo: z.literal("avisar"), motivo: z.enum(["demora", "cierre"]), profesionalId: id, desde: fecha, hasta: fecha, horaDesde: hhmm, horaHasta: hhmm, minutos: z.number().int().min(5).max(240).optional() }),
  z.object({ tipo: z.literal("automatico"), cual: z.enum(AUTOMATICOS_CLAVES), encender: z.boolean() }),
]);
const AccionSchema = z.union([Sola, z.object({ tipo: z.literal("lote"), acciones: z.array(Sola).min(1).max(12), despues: z.string().max(500).optional() })]);

/** Los formularios terminan yendo a otra pantalla; aquí sólo interesa a cuál, porque la conversación sigue abierta. */
async function sinIr(accion: () => Promise<ActionState>): Promise<{ error: string } | { a: string }> {
  try {
    const r = await accion();
    return r.error ? { error: r.error } : { a: "" };
  } catch (e) {
    if (e instanceof Error && isRedirectError(e)) return { a: getURLFromRedirectError(e) };
    throw e;
  }
}
const formulario = (datos: Record<string, string | number | undefined>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(datos)) if (v !== undefined) fd.set(k, String(v));
  return fd;
};
const VACIO: ActionState = { error: null };

/** Lo que cambia datos, después de que la persona lo revisó y lo aceptó. Pasa por las mismas comprobaciones que las pantallas. */
export async function hacerConAyudante(entrada: Accion): Promise<Respuesta> {
  const d = AccionSchema.safeParse(entrada);
  if (!d.success) return { texto: "No se guardó: los datos llegaron incompletos.", error: true };
  if (d.data.tipo !== "lote") return hacerUna(d.data);
  const partes: Respuesta[] = [];
  for (const a of d.data.acciones) partes.push(await hacerUna(a));
  const mal = partes.filter((p) => p.error).length;
  const texto = mal ? `Hice ${partes.length - mal} de ${partes.length}. Mira lo que faltó.` : partes.length === 1 ? "Eso ya quedó." : `Las ${partes.length} cosas quedaron hechas.`;
  if (!d.data.despues) return { texto, partes };
  const falta = await pedirAyudante({ frase: d.data.despues });
  return { texto: `${texto} Ahora lo que faltaba:`, partes: [...partes, falta], espera: falta.espera, memoria: falta.memoria };
}

async function hacerUna(a: z.infer<typeof Sola>): Promise<Respuesta> {
  if (a.tipo === "avisar") {
    await requerir(a.motivo === "demora" ? "operarAgenda" : "disponibilidad");
    const { nuevos, repetidos } = await enviarAvisos(a, (await requerirSede()).id);
    if (nuevos) after(() => procesarCola({ limite: nuevos }).catch((e) => console.error("Avisos del agente:", e instanceof Error ? e.message : e)));
    if (!nuevos) return { texto: repetidos ? "Ya se les había avisado; no les escribí otra vez." : "Ya no hay a quién avisarle." };
    return { texto: `Listo, ${nuevos === 1 ? "el mensaje va en camino" : `los ${nuevos} mensajes van en camino`}.${repetidos ? ` A ${repetidos} ya se les había avisado.` : ""}`, enlace: { href: `/agenda?fecha=${a.desde}`, label: "Ver la agenda" } };
  }
  if (a.tipo === "automatico") {
    const u = await requerir("configuracion");
    await guardarConfig("automatizaciones", { ...(await leerConfig("automatizaciones")), [a.cual]: a.encender }, u.id);
    revalidatePath("/automatizaciones");
    return { texto: a.encender ? "Listo, quedó encendido." : "Listo, quedó apagado.", enlace: { href: "/automatizaciones", label: "Ver las automatizaciones" } };
  }
  if (a.tipo === "cita") {
    await requerir("agendar");
    const sede = await requerirSede();
    if (a.urgencia) await requerir("urgencias");
    const inicio = desdeInputLocal(a.inicio);
    if (inicio.getTime() < Date.now() - (a.urgencia ? 3_600_000 : 0)) return { texto: "No se guardó: esa hora ya pasó.", error: true };
    if (a.reprogramar) {
      const [vieja] = await db.select({ sedeId: schema.turnos.sedeId, pacienteId: schema.turnos.pacienteId }).from(schema.turnos).where(eq(schema.turnos.id, a.reprogramar));
      if (!vieja || vieja.pacienteId !== a.pacienteId || !(await puedeOperarEnSede(vieja.sedeId))) return { texto: "No se movió: esa cita no es de este paciente o es de otra sede.", error: true };
    }
    const r = await reservar({ reprogramadoDe: a.reprogramar, pacienteId: a.pacienteId, servicioId: a.servicioId, profesionalId: a.profesionalId, sedeId: sede.id, inicio, urgencia: a.urgencia, origen: "recepcion" });
    if (r.error !== undefined) return { texto: `No se guardó. ${r.error}`, error: true, opciones: [{ label: "Ver otras horas", orden: { herramienta: a.reprogramar ? "reprogramar" : "agendar", turnoId: a.reprogramar, pacienteId: a.pacienteId, servicioId: a.servicioId, fecha: a.inicio.slice(0, 10) } }] };
    revalidatePath("/agenda");
    revalidatePath("/");
    return { texto: a.reprogramar ? "Listo, la cita quedó en la nueva hora." : "Listo, la cita quedó en la agenda.", enlace: { href: `/agenda?fecha=${a.inicio.slice(0, 10)}`, label: "Verla en la agenda" } };
  }
  const no = (error: string): Respuesta => ({ texto: `No se guardó. ${error}`, error: true });
  if (a.tipo === "tarea" || a.tipo === "alerta") {
    const r = await crearNota(VACIO, formulario({ pacienteId: a.pacienteId, tipo: a.tipo, texto: a.texto, para: a.tipo === "tarea" ? a.para : undefined }));
    if (r.error) return no(r.error);
    return a.tipo === "tarea" ? { texto: "Listo, la tarea quedó creada.", enlace: { href: "/tareas", label: "Ver tareas" } } : { texto: "Listo, el aviso quedó en su ficha.", enlace: { href: `/pacientes/${a.pacienteId}`, label: "Abrir su ficha" } };
  }
  if (a.tipo === "hecha") {
    await cerrarNota(formulario({ id: a.notaId }));
    return { texto: "Listo, la tarea quedó hecha.", enlace: { href: "/tareas", label: "Ver tareas" } };
  }
  if (a.tipo === "espera") {
    const r = await agregarEspera(VACIO, formulario({ pacienteId: a.pacienteId, servicioId: a.servicioId, nota: a.nota }));
    return r.error ? no(r.error) : { texto: "Listo, quedó en la lista de espera.", enlace: { href: "/huecos", label: "Ver la lista" } };
  }
  if (a.tipo === "gasto") {
    const r = await sinIr(() => registrarEgreso(VACIO, formulario({ concepto: a.concepto, monto: a.monto, metodo: a.metodo, categoria: a.categoria })));
    return "error" in r ? { ...no(r.error), enlace: { href: "/caja", label: "Ir a caja" } } : { texto: "Listo, el gasto quedó registrado.", enlace: { href: "/caja", label: "Ver en caja" } };
  }
  if (a.tipo === "bloqueo") {
    const r = await sinIr(() => crearBloqueo(VACIO, formulario({ ...a, tipo: "licencia" })));
    if ("error" in r) return no(r.error);
    revalidatePath("/agenda");
    const n = (await citasEntre(a)).length;
    return {
      texto: "Listo, la agenda quedó cerrada en ese tiempo.",
      opciones: n ? [{ label: n === 1 ? "Escribirle a quien tenía cita" : `Escribirles a los ${n} que tenían cita`, orden: { herramienta: "avisar_cierre", profesionalId: a.profesionalId, fecha: a.desde, hasta: a.hasta, hora: a.horaDesde, horaHasta: a.horaHasta } }] : undefined,
      enlace: { href: "/disponibilidad", label: "Ver los bloqueos" },
    };
  }
  if (a.tipo === "paciente") {
    const r = await sinIr(() => guardarPaciente(VACIO, formulario({ ...a, tipo: undefined })));
    if ("error" in r) return no(r.error);
    const nuevo = Number(/\/pacientes\/(\d+)/.exec(r.a)?.[1]) || undefined;
    return { texto: "Listo, quedó registrado. Falta completar su ficha y preguntarle si autoriza que le escribamos.", memoria: { pacienteId: nuevo }, enlace: { href: r.a || "/pacientes", label: "Abrir su ficha" }, opciones: nuevo && permitido(await getUsuarioActual(), "agendar") ? [{ label: "Darle una cita", orden: { herramienta: "agendar", pacienteId: nuevo } }] : undefined };
  }
  const fd = new FormData();
  await requerir("operarAgenda");
  const leer = async () => (await db.select({ estado: schema.turnos.estado, sedeId: schema.turnos.sedeId }).from(schema.turnos).where(eq(schema.turnos.id, a.turnoId)))[0];
  const antes = await leer();
  if (!antes || !(await puedeOperarEnSede(antes.sedeId))) return { texto: "No se cambió: esa cita no es de tu sede.", error: true };
  fd.set("id", String(a.turnoId));
  fd.set("estado", a.estado);
  await cambiarEstadoTurno(fd);
  if ((await leer())?.estado !== a.estado) return { texto: "No se cambió: alguien movió esa cita antes. Mírala en la agenda.", error: true, enlace: { href: "/agenda", label: "Ver la agenda" } };
  return { texto: { en_sala: "Listo, quedó en sala de espera.", confirmado: "Listo, la cita quedó confirmada.", cancelado: "Listo, la cita quedó cancelada.", ausente: "Listo, quedó anotado que no vino." }[a.estado], enlace: { href: "/agenda", label: "Ver la agenda" } };
}

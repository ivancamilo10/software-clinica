/** El ayudante del software: ejecuta una orden ya entendida con los permisos y la sede de quien la pide. No cambia nada: lo que modifica datos se devuelve por confirmar. */
import "server-only";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { UsuarioSesion } from "./auth";
import { normalizar } from "./asistente-nlu";
import { posiblesNombres, serviciosEn, type Fila, type Orden, type Respuesta } from "./ayudante-nlu";
import { PREGUNTAS } from "./ayuda";
import { buscarPacientes, pacientePorId, type PacienteEncontrado } from "./buscar-actions";
import { getDeudores } from "./deudas";
import { filas } from "./facturacion";
import { aMinutos, desdeInputLocal, fmtDiaISO, fmtFecha, fmtHora, fmtMoneda, hoyISO, rangoDia, sumarDias } from "./fechas";
import { getPorVencer, getProductosConStock } from "./inventario";
import { MODULO_DE, puede, type Permiso } from "./permisos";
import { moduloActivo } from "./plan";
import { getAgenda } from "./queries";
import { getPorRecuperar } from "./recuperar";
import { buscarHuecos, type Hueco } from "./reservas";
import type { SedeBasica } from "./sede";
import { getFinanzas, nombreMes } from "./tablero";
import { getTareas } from "./tareas";
import { normalizarCelular } from "./telefono";

const { turnos, pacientes, servicios, profesionales } = schema;

const PERMISO: Partial<Record<Orden["herramienta"], Permiso>> = {
  agenda: "agenda",
  huecos: "agenda",
  agendar: "agendar",
  llego: "operarAgenda",
  confirmar: "operarAgenda",
  cancelar: "operarAgenda",
  sin_confirmar: "agenda",
  proxima_cita: "agenda",
  paciente: "pacientes",
  deudas: "caja",
  recuperar: "tareas",
  cumpleanos: "tareas",
  inventario: "inventario",
  ingresos: "verIngresos",
  tarea: "tareas",
  mensaje: "tareas",
};
const MAX = 8;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const primero = (nombre: string) => nombre.split(" ")[0];
export const permitido = (u: UsuarioSesion, p: Permiso) => puede(u.rol, p) && (!MODULO_DE[p] || moduloActivo(MODULO_DE[p]));
const enlaceWa = (telefono: string | null | undefined, texto: string) => {
  const c = normalizarCelular(telefono);
  return c ? `https://wa.me/${c}?text=${encodeURIComponent(texto)}` : undefined;
};
/** "hoy", "mañana" o "el viernes, 26 de diciembre". */
const elDia = (f: string) => (f === hoyISO() ? "hoy" : f === sumarDias(hoyISO(), 1) ? "mañana" : `el ${fmtDiaISO(f).toLocaleLowerCase("es")}`);

export type Contexto = { u: UsuarioSesion; sede: SedeBasica; frase: string };

/** Palabras de la frase que existen como nombre, apellido o documento de algún paciente. */
export async function nombresEnBase(palabras: string[]) {
  if (!palabras.length) return [];
  const r = await db.execute(sql`
    select v.w from (values ${sql.join(palabras.slice(0, 40).map((w) => sql`(${w}::text)`), sql`, `)}) v(w)
    where exists (select 1 from pacientes p where p.documento = v.w
      or ' ' || translate(lower(p.nombres || ' ' || p.apellidos), 'áéíóúüñ', 'aeiouun') || ' ' like '% ' || v.w || ' %')`);
  return filas<{ w: string }>(r).map((x) => x.w);
}

/** El paciente de la orden, o la respuesta que pide aclararlo. */
async function resolverPaciente({ u, frase }: Contexto, o: Orden, pregunta = "¿De qué paciente? Escribe su nombre o documento."): Promise<{ p: PacienteEncontrado } | { r: Respuesta }> {
  if (o.pacienteId) {
    const p = await pacientePorId(o.pacienteId);
    return p ? { p } : { r: { texto: "Ese paciente ya no está.", error: true } };
  }
  const dichas = posiblesNombres(o.paciente ?? frase);
  // Si contestó sólo el nombre, vale aunque lo haya escrito a medias.
  const palabras = o.paciente ? dichas : await nombresEnBase(dichas);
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
const serviciosDe = (sedeId: number) =>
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

async function resolverServicio({ frase, sede }: Contexto, o: Orden, pregunta: string): Promise<{ s: { id: number; nombre: string } } | { r: Respuesta }> {
  const todos = await serviciosDe(sede.id);
  const fijo = o.servicioId ? todos.find((s) => s.id === o.servicioId) : undefined;
  if (fijo) return { s: fijo };
  const hallados = serviciosEn(o.servicio ?? frase, todos);
  if (hallados.length === 1) return { s: hallados[0] };
  const base = { ...o, servicio: undefined };
  return { r: { texto: pregunta, opciones: (hallados.length ? hallados : todos).slice(0, 14).map((s) => ({ label: s.nombre, orden: { ...base, servicioId: s.id } })), espera: { campo: "servicio", orden: base } } };
}

const horaDe = (valor: string) => valor.slice(11, 16);
const etiqueta = (h: Hueco, variosPros: boolean, conDia: boolean) =>
  `${conDia ? `${fmtFecha(desdeInputLocal(h.valor))}, ` : ""}${fmtHora(desdeInputLocal(h.valor))}${variosPros ? ` · ${h.profesional}` : ""}`;

/** Horas libres que cumplen lo pedido. Con hora exacta ocupada, las más cercanas. */
async function horas({ sede }: Contexto, o: Orden, servicioId: number | null) {
  const todas = await buscarHuecos({ servicioId, sedeId: sede.id, profesionalId: o.profesionalId, desde: o.fecha, dias: o.fecha ? 1 : 30, limite: o.fecha ? 80 : 8, porDia: o.fecha ? 80 : 4, horasMinimas: 0 });
  const deFranja = o.franja ? todas.filter((h) => (o.franja === "manana") === aMinutos(horaDe(h.valor)) < 720) : todas;
  const exacta = o.hora ? deFranja.find((h) => horaDe(h.valor) === o.hora) : undefined;
  const lejos = (h: Hueco) => Math.abs(aMinutos(horaDe(h.valor)) - aMinutos(o.hora!));
  const lista = o.hora ? [...deFranja].sort((a, b) => lejos(a) - lejos(b)).slice(0, MAX).sort((a, b) => a.valor.localeCompare(b.valor)) : repartir(deFranja, MAX);
  return { exacta: o.fecha ? exacta : undefined, lista, varios: new Set(lista.map((h) => h.profesionalId)).size > 1 };
}
const repartir = <T,>(l: T[], n: number) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor((i * l.length) / n)]));

async function agendar(c: Contexto, o: Orden): Promise<Respuesta> {
  if (o.fecha && o.fecha < hoyISO()) return { texto: "Ese día ya pasó. ¿Para cuándo la cita?", espera: { campo: "cuando", orden: { ...o, fecha: undefined, hora: undefined } } };
  const rp = await resolverPaciente(c, o, "¿Para qué paciente? Escribe su nombre o documento.");
  // Lo que ya se dijo no se vuelve a preguntar, aunque falte otra cosa.
  const dicho = o.servicioId ? undefined : serviciosEn(o.servicio ?? c.frase, await serviciosDe(c.sede.id));
  const conServicio: Orden = dicho?.length === 1 ? { ...o, servicioId: dicho[0].id, servicio: undefined } : o;
  if ("r" in rp) return { ...rp.r, opciones: rp.r.opciones?.map((x) => ({ ...x, orden: { ...conServicio, pacienteId: x.orden.pacienteId, paciente: undefined } })), espera: rp.r.espera && { campo: "paciente", orden: { ...conServicio, paciente: undefined } } };
  const conPaciente: Orden = { ...conServicio, paciente: undefined, pacienteId: rp.p.id };
  const rs = await resolverServicio(c, conPaciente, `¿Qué servicio para ${rp.p.nombre}?`);
  if ("r" in rs) return rs.r;
  const base: Orden = { ...conPaciente, servicioId: rs.s.id, servicio: undefined };
  const { exacta, lista, varios } = await horas(c, base, rs.s.id);
  if (exacta) {
    const f = desdeInputLocal(exacta.valor);
    return {
      texto: "Revisa los datos antes de guardar.",
      confirmar: {
        titulo: rp.p.nombre,
        lineas: [rs.s.nombre, `${fmtDiaISO(exacta.valor.slice(0, 10))}, ${fmtHora(f)}`, `${exacta.profesional} en ${exacta.sede}`],
        boton: "Dar la cita",
        accion: { tipo: "cita", pacienteId: rp.p.id, servicioId: rs.s.id, profesionalId: exacta.profesionalId, inicio: exacta.valor },
      },
      opciones: [{ label: "Otra hora", orden: { ...base, hora: undefined, profesionalId: undefined } }],
    };
  }
  const espera = { campo: "cuando" as const, orden: { ...base, fecha: undefined, hora: undefined, franja: undefined, profesionalId: undefined } };
  if (!lista.length) return { texto: `No hay horas libres ${o.fecha ? elDia(o.fecha) : "en los próximos 30 días"}${o.franja ? ` en la ${o.franja === "manana" ? "mañana" : "tarde"}` : ""} para ${rs.s.nombre}. Escribe otro día.`, opciones: o.fecha ? [{ label: "Ver las próximas libres", orden: espera.orden }] : undefined, espera };
  return {
    texto: `${o.hora && o.fecha ? `A esa hora no hay espacio. ` : ""}${rs.s.nombre} para ${rp.p.nombre}: elige una hora${o.fecha ? ` para ${elDia(o.fecha)}` : ""} o escribe otro día.`,
    opciones: lista.map((h) => ({ label: etiqueta(h, varios, !o.fecha), orden: { ...base, fecha: h.valor.slice(0, 10), hora: horaDe(h.valor), franja: undefined, profesionalId: h.profesionalId } })),
    espera,
  };
}

async function huecos(c: Contexto, o: Orden): Promise<Respuesta> {
  if (o.fecha && o.fecha < hoyISO()) return { texto: "Ese día ya pasó. Pregúntame por hoy o más adelante." };
  const hallados = serviciosEn(o.servicio ?? c.frase, await serviciosDe(c.sede.id));
  const s = hallados.length === 1 ? hallados[0] : undefined;
  const { lista, varios } = await horas(c, o, s?.id ?? null);
  if (!lista.length) return { texto: `No hay horas libres ${o.fecha ? elDia(o.fecha) : "en los próximos 30 días"}.`, enlace: { href: "/disponibilidad", label: "Revisar horarios" } };
  const texto = `Horas libres ${o.fecha ? elDia(o.fecha) : "más cercanas"}${s ? ` para ${s.nombre}` : ""}.`;
  if (!permitido(c.u, "agendar")) return { texto, filas: lista.map((h) => ({ titulo: etiqueta(h, varios, !o.fecha) })) };
  return { texto: `${texto} Toca una para dar la cita.`, opciones: lista.map((h) => ({ label: etiqueta(h, varios, !o.fecha), orden: { herramienta: "agendar", servicioId: s?.id, fecha: h.valor.slice(0, 10), hora: horaDe(h.valor), profesionalId: h.profesionalId } })) };
}

const ESTADO = { pendiente: "Sin confirmar", confirmado: "Confirmada", en_sala: "En sala", en_atencion: "En consulta", atendido: "Atendido", ausente: "No vino", cancelado: "Cancelada", reprogramado: "Reprogramada" } as const;

async function agenda({ sede }: Contexto, o: Orden): Promise<Respuesta> {
  const fecha = o.fecha ?? hoyISO();
  const citas = (await getAgenda(fecha, sede.id)).filter((t) => t.estado !== "cancelado" && t.estado !== "reprogramado");
  const enlace = { href: `/agenda?fecha=${fecha}`, label: "Ver la agenda" };
  if (!citas.length) return { texto: `No hay citas ${elDia(fecha)}.`, enlace };
  return {
    texto: `Hay ${plural(citas.length, "cita", "citas")} ${elDia(fecha)}.`,
    filas: citas.slice(0, 25).map((t) => ({ titulo: `${fmtHora(t.inicio)}  ${t.paciente}`, detalle: [t.servicio ?? "Consulta", ESTADO[t.estado]].join(", "), href: `/pacientes/${t.pacienteId}` })),
    enlace,
  };
}

async function sinConfirmar({ u, sede }: Contexto, o: Orden): Promise<Respuesta> {
  const fecha = o.fecha ?? sumarDias(hoyISO(), 1);
  const { inicio, fin } = rangoDia(fecha);
  const lista = await db
    .select({ inicio: turnos.inicio, id: pacientes.id, nombre: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`, tel: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})`, canal: pacientes.canalRecordatorio, servicio: servicios.nombre })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(and(eq(turnos.sedeId, sede.id), eq(turnos.estado, "pendiente"), gte(turnos.inicio, inicio), lt(turnos.inicio, fin), gte(turnos.inicio, new Date())))
    .orderBy(asc(turnos.inicio));
  if (!lista.length) return { texto: `Nadie está sin confirmar ${elDia(fecha)}.`, enlace: { href: `/agenda?fecha=${fecha}`, label: "Ver la agenda" } };
  const escribe = permitido(u, "tareas");
  return {
    texto: `${plural(lista.length, "cita sin confirmar", "citas sin confirmar")} ${elDia(fecha)}.${escribe ? " El mensaje de WhatsApp ya está escrito: ábrelo y envíalo." : ""}`,
    filas: lista.map((t) => ({
      titulo: t.nombre,
      detalle: `${fmtHora(t.inicio)}, ${t.servicio ?? "Consulta"}${escribe && !t.canal ? ". No ha autorizado mensajes" : ""}`,
      href: `/pacientes/${t.id}`,
      whatsapp: escribe && t.canal ? enlaceWa(t.tel, `Hola ${primero(t.nombre)}, te recordamos tu cita ${elDia(fecha)} a las ${fmtHora(t.inicio)} en ${sede.nombre}. ¿Nos confirmas que vienes?`) : undefined,
    })),
  };
}

const PASO = {
  llego: { estado: "en_sala", desde: ["pendiente", "confirmado", "ausente"], boton: "Marcar que llegó", nada: "no tiene citas por atender hoy" },
  confirmar: { estado: "confirmado", desde: ["pendiente"], boton: "Confirmar la cita", nada: "no tiene citas por confirmar" },
  cancelar: { estado: "cancelado", desde: ["pendiente", "confirmado"], boton: "Cancelar la cita", nada: "no tiene citas próximas" },
} as const;

async function cambiarCita(c: Contexto, o: Orden & { herramienta: keyof typeof PASO }): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o);
  if ("r" in rp) return rp.r;
  const paso = PASO[o.herramienta];
  const hoy = rangoDia(hoyISO());
  const dia = o.fecha ? rangoDia(o.fecha) : null;
  const lista = await db
    .select({ id: turnos.id, inicio: turnos.inicio, servicio: servicios.nombre, profesional: profesionales.nombre })
    .from(turnos)
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(
      and(
        eq(turnos.pacienteId, rp.p.id),
        eq(turnos.sedeId, c.sede.id),
        inArray(turnos.estado, [...paso.desde]),
        gte(turnos.inicio, dia?.inicio ?? hoy.inicio),
        dia || o.herramienta === "llego" ? lt(turnos.inicio, (dia ?? hoy).fin) : undefined,
        o.turnoId ? eq(turnos.id, o.turnoId) : undefined,
      ),
    )
    .orderBy(asc(turnos.inicio))
    .limit(MAX);
  if (!lista.length) return { texto: `${rp.p.nombre} ${paso.nada}${o.fecha ? ` ${elDia(o.fecha)}` : ""} en ${c.sede.nombre}.`, enlace: { href: `/pacientes/${rp.p.id}`, label: "Abrir su ficha" } };
  if (lista.length > 1) return { texto: `¿Cuál cita de ${rp.p.nombre}?`, opciones: lista.map((t) => ({ label: `${fmtFecha(t.inicio)}, ${fmtHora(t.inicio)} · ${t.servicio ?? "Consulta"}`, orden: { ...o, paciente: undefined, pacienteId: rp.p.id, turnoId: t.id } })) };
  const [t] = lista;
  return {
    texto: o.herramienta === "cancelar" ? "La hora queda libre para otra persona." : "Revisa que sea la cita correcta.",
    confirmar: { titulo: rp.p.nombre, lineas: [t.servicio ?? "Consulta", `${fmtDiaISO(hoyISO(t.inicio))}, ${fmtHora(t.inicio)}`, t.profesional], boton: paso.boton, accion: { tipo: "estado", turnoId: t.id, estado: paso.estado } },
  };
}

async function proximaCita(c: Contexto, o: Orden): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o);
  if ("r" in rp) return rp.r;
  const lista = await db
    .select({ inicio: turnos.inicio, estado: turnos.estado, servicio: servicios.nombre, sede: schema.sedes.nombre })
    .from(turnos)
    .innerJoin(schema.sedes, eq(turnos.sedeId, schema.sedes.id))
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(and(eq(turnos.pacienteId, rp.p.id), gte(turnos.inicio, new Date()), inArray(turnos.estado, ["pendiente", "confirmado"])))
    .orderBy(asc(turnos.inicio))
    .limit(5);
  if (!lista.length) return { texto: `${rp.p.nombre} no tiene citas próximas.`, opciones: permitido(c.u, "agendar") ? [{ label: "Darle una cita", orden: { herramienta: "agendar", pacienteId: rp.p.id } }] : undefined };
  return { texto: `${rp.p.nombre} tiene ${plural(lista.length, "cita próxima", "citas próximas")}.`, filas: lista.map((t) => ({ titulo: `${fmtDiaISO(hoyISO(t.inicio))}, ${fmtHora(t.inicio)}`, detalle: `${t.servicio ?? "Consulta"}, ${ESTADO[t.estado]}, ${t.sede}`, href: `/agenda?fecha=${hoyISO(t.inicio)}` })) };
}

async function paciente(c: Contexto, o: Orden): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o);
  if ("r" in rp) return rp.r;
  const [d] = await db.select({ tel: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})` }).from(pacientes).where(eq(pacientes.id, rp.p.id));
  const id = rp.p.id;
  return {
    texto: `${rp.p.nombre}, ${rp.p.tipoDocumento} ${rp.p.documento}.${d?.tel ? ` Celular ${d.tel}.` : " No tiene celular registrado."}`,
    enlace: { href: `/pacientes/${id}`, label: "Abrir su ficha" },
    opciones: [
      permitido(c.u, "agenda") && { label: "Próximas citas", orden: { herramienta: "proxima_cita" as const, pacienteId: id } },
      permitido(c.u, "agendar") && { label: "Darle una cita", orden: { herramienta: "agendar" as const, pacienteId: id } },
      permitido(c.u, "caja") && { label: "¿Debe algo?", orden: { herramienta: "deudas" as const, pacienteId: id } },
      permitido(c.u, "tareas") && { label: "Escribirle", orden: { herramienta: "mensaje" as const, pacienteId: id } },
    ].filter((x) => x !== false),
  };
}

async function deudas(c: Contexto, o: Orden): Promise<Respuesta> {
  const nombrado = o.pacienteId || o.paciente || (await nombresEnBase(posiblesNombres(c.frase))).length;
  if (nombrado) {
    const rp = await resolverPaciente(c, o);
    if ("r" in rp) return rp.r;
    const [d] = await getDeudores(null, rp.p.id);
    if (!d) return { texto: `${rp.p.nombre} no debe nada.` };
    return { texto: `${rp.p.nombre} debe ${fmtMoneda(d.total)}.`, filas: d.deudas.map((x) => ({ titulo: x.concepto, detalle: `Desde el ${fmtFecha(x.desde)}`, valor: fmtMoneda(x.monto) })), enlace: { href: `/deudas?q=${encodeURIComponent(rp.p.nombre)}`, label: "Cobrar" } };
  }
  const lista = await getDeudores(c.sede.id);
  if (!lista.length) return { texto: "Nadie debe dinero." };
  return {
    texto: `${plural(lista.length, "paciente debe", "pacientes deben")}. Primero lo más antiguo.`,
    filas: lista.slice(0, MAX).map((d) => ({ titulo: d.paciente, detalle: `Desde el ${fmtFecha(d.desde)}`, valor: fmtMoneda(d.total), href: `/pacientes/${d.pacienteId}`, whatsapp: permitido(c.u, "tareas") ? enlaceWa(d.telefono, `Hola ${primero(d.paciente)}, te escribimos de ${c.sede.nombre}. Tienes un saldo pendiente de ${fmtMoneda(d.total)}. ¿Te ayudamos con el pago?`) : undefined })),
    enlace: { href: "/deudas", label: "Ver todos" },
  };
}

async function recuperar(): Promise<Respuesta> {
  const { porEscribir } = await getPorRecuperar(6);
  if (!porEscribir.length) return { texto: "Nadie lleva más de 6 meses sin volver.", enlace: { href: "/recuperar", label: "Ver otros plazos" } };
  return {
    texto: `${plural(porEscribir.length, "paciente lleva", "pacientes llevan")} más de 6 meses sin volver y no ${porEscribir.length === 1 ? "tiene" : "tienen"} cita. Desde la lista les escribes y queda anotado.`,
    filas: porEscribir.slice(0, MAX).map((p) => ({ titulo: p.nombre, detalle: `Última visita: ${fmtFecha(new Date(p.ultima))}${p.servicio ? `, ${p.servicio}` : ""}`, href: `/pacientes/${p.id}` })),
    enlace: { href: "/recuperar", label: "Escribirles" },
  };
}

async function cumpleanos(): Promise<Respuesta> {
  const { cumpleanos: lista } = await getTareas({ clinicas: false });
  if (!lista.length) return { texto: "Nadie cumple años en los próximos 7 días." };
  return { texto: "Cumplen años en los próximos 7 días.", filas: lista.map((p) => ({ titulo: String(p.paciente), detalle: `${p.dia}, cumple ${p.edad}`, href: `/pacientes/${p.id}`, whatsapp: enlaceWa(p.telefono as string | null, `Hola ${primero(String(p.paciente))}, de parte del equipo de la Dra. Angélica Gnecco te deseamos un feliz cumpleaños.`) })) };
}

async function bajos(sedeId: number) {
  return (await getProductosConStock(sedeId)).filter((x) => x.p.activo && x.stock <= x.p.stockMinimo);
}

async function inventario({ sede }: Contexto): Promise<Respuesta> {
  const [faltan, vencen] = await Promise.all([bajos(sede.id), getPorVencer(sede.id)]);
  const enlace = { href: "/inventario", label: "Ver productos" };
  if (!faltan.length && !vencen.length) return { texto: "No falta nada y ningún lote vence en 60 días.", enlace };
  return {
    texto: [faltan.length && `${plural(faltan.length, "producto llegó", "productos llegaron")} al mínimo`, vencen.length && `${plural(vencen.length, "lote vence", "lotes vencen")} en 60 días`].filter(Boolean).join(" y ") + ".",
    filas: [...faltan.slice(0, 15).map((x): Fila => ({ titulo: x.p.nombre, detalle: `Mínimo ${x.p.stockMinimo}`, valor: `Quedan ${x.stock}` })), ...vencen.slice(0, 10).map((v): Fila => ({ titulo: v.nombre, detalle: `Lote ${v.lote ?? "sin número"}, ${v.cantidad} und.`, valor: `Vence ${fmtFecha(new Date(`${String(v.venceEn).slice(0, 10)}T12:00:00Z`))}` }))],
    enlace,
  };
}

async function ingresos(o: Orden): Promise<Respuesta> {
  const mes = o.mes ?? hoyISO().slice(0, 7);
  if (mes > hoyISO().slice(0, 7)) return { texto: "Ese mes todavía no empieza." };
  const { meses, servicios: porServicio } = await getFinanzas(mes, 2);
  const [antes, este] = meses;
  return {
    texto: `En ${nombreMes(mes).toLocaleLowerCase("es")}${mes === hoyISO().slice(0, 7) ? ", hasta hoy," : ""} entraron ${fmtMoneda(este.ingresos)} en todas las sedes.`,
    filas: [
      { titulo: "Gastos", valor: fmtMoneda(este.gastos) },
      { titulo: "Queda", detalle: "Lo que entró menos los gastos", valor: fmtMoneda(este.ingresos - este.gastos) },
      { titulo: "Pacientes atendidos", valor: String(este.atendidas) },
      { titulo: `Todo ${nombreMes(antes.mes).toLocaleLowerCase("es")}`, detalle: "Lo que entró el mes anterior", valor: fmtMoneda(antes.ingresos) },
      ...(porServicio[0] ? [{ titulo: "Lo que más vendió", detalle: porServicio[0].nombre, valor: fmtMoneda(porServicio[0].v) }] : []),
    ],
    enlace: { href: "/indicadores", label: "Ver indicadores" },
  };
}

async function resumen(c: Contexto): Promise<Respuesta> {
  const { u, sede } = c;
  const hoy = hoyISO();
  const lista: Fila[] = [];
  if (permitido(u, "agenda")) {
    const [citas, manana] = await Promise.all([getAgenda(hoy, sede.id), getAgenda(sumarDias(hoy, 1), sede.id)]);
    const vivas = citas.filter((t) => t.estado !== "cancelado" && t.estado !== "reprogramado");
    const faltan = vivas.filter((t) => ["pendiente", "confirmado", "en_sala"].includes(t.estado)).length;
    const sin = manana.filter((t) => t.estado === "pendiente").length;
    lista.push({ titulo: "Citas de hoy", detalle: vivas.length ? `Faltan ${faltan} por atender` : undefined, valor: String(vivas.length), href: "/agenda" });
    lista.push({ titulo: "Sin confirmar mañana", valor: String(sin), href: `/agenda?fecha=${sumarDias(hoy, 1)}` });
  }
  if (permitido(u, "tareas")) {
    const t = await getTareas({ clinicas: permitido(u, "clinico") });
    const n = t.presupuestos.length + t.packs.length + t.cumpleanos.length + t.biopsias.length + t.lesiones.length;
    lista.push({ titulo: "Tareas por hacer", valor: String(n), href: "/tareas" });
    if (t.biopsias.length) lista.push({ titulo: "Biopsias sin resultado", valor: String(t.biopsias.length), href: "/tareas" });
  }
  if (permitido(u, "caja")) lista.push({ titulo: "Pacientes que deben", valor: String((await getDeudores(sede.id)).length), href: "/deudas" });
  if (permitido(u, "inventario")) lista.push({ titulo: "Productos en el mínimo", valor: String((await bajos(sede.id)).length), href: "/inventario" });
  return { texto: `Así va ${sede.nombre} hoy.`, filas: lista };
}

async function tarea(c: Contexto, o: Orden): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o, "¿Sobre qué paciente? La tarea queda en su ficha.");
  if ("r" in rp) return rp.r;
  // «Una tarea para Laura» dice de quién es, pero no qué hay que hacer.
  const palabras = normalizar(o.texto ?? "").split(/[^a-z0-9ñ]+/).filter(Boolean);
  if (!o.texto || palabras.every((p) => normalizar(rp.p.nombre).split(" ").includes(p))) return { texto: `¿Qué hay que hacer con ${rp.p.nombre}?`, espera: { campo: "texto", orden: { ...o, texto: undefined, paciente: undefined, pacienteId: rp.p.id } } };
  const para = o.fecha && o.fecha >= hoyISO() ? o.fecha : undefined;
  return { texto: "La tarea la verá todo el equipo.", confirmar: { titulo: rp.p.nombre, lineas: [o.texto, para ? `Para ${elDia(para)}` : "Sin fecha"], boton: "Crear la tarea", accion: { tipo: "tarea", pacienteId: rp.p.id, texto: o.texto, para } } };
}

async function mensaje(c: Contexto, o: Orden): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o, "¿A qué paciente le escribo?");
  if ("r" in rp) return rp.r;
  if (!o.texto) return { texto: `¿Qué le digo a ${rp.p.nombre}?`, espera: { campo: "texto", orden: { ...o, paciente: undefined, pacienteId: rp.p.id } } };
  const [d] = await db.select({ canal: pacientes.canalRecordatorio, tel: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})` }).from(pacientes).where(eq(pacientes.id, rp.p.id));
  const ficha = { href: `/pacientes/${rp.p.id}`, label: "Abrir su ficha" };
  if (!d?.canal) return { texto: `${rp.p.nombre} no ha autorizado que le escribamos. Se cambia en su ficha.`, enlace: ficha };
  const celular = normalizarCelular(d.tel);
  if (!celular) return { texto: `${rp.p.nombre} no tiene un celular válido en su ficha.`, enlace: ficha };
  const saludo = /^hola\b/i.test(o.texto) ? "" : `Hola ${primero(rp.p.nombre)}, te escribimos de la consulta de la Dra. Angélica Gnecco. `;
  return { texto: `Mensaje para ${rp.p.nombre}. Corrígelo si quieres y envíalo desde WhatsApp.`, mensaje: { celular, texto: `${saludo}${o.texto}${/[.?!]$/.test(o.texto) ? "" : "."}` } };
}

/** Preguntas de uso: la respuesta escrita que más se parece. Nunca se inventa. */
function responderAyuda({ u, frase }: Contexto): Respuesta | null {
  const raiz = (p: string) => p.slice(0, 5);
  const palabras = (s: string) => new Set(normalizar(s).split(/[^a-z0-9ñ]+/).filter((p) => p.length > 3 && !["como", "puedo", "hago", "para", "donde", "cuando", "tengo", "quiero", "esta", "este"].includes(p)).map(raiz));
  const dichas = palabras(frase);
  const [mejor] = PREGUNTAS.filter((x) => !x.permiso || permitido(u, x.permiso))
    .map((x) => {
      const p = palabras(x.p);
      const r = palabras(x.r);
      return { x, n: [...dichas].reduce((a, w) => a + (p.has(w) ? 2 : r.has(w) ? 1 : 0), 0) };
    })
    .sort((a, b) => b.n - a.n);
  if (!mejor || mejor.n < 3) return null;
  return { texto: mejor.x.r, enlace: mejor.x.href ? { href: mejor.x.href, label: mejor.x.ver ?? "Abrir" } : { href: "/ayuda", label: "Ver más ayuda" } };
}

/** Ejemplos que sí puede usar quien pregunta. Son los mismos botones del comienzo. */
export function sugerencias(u: UsuarioSesion): { label: string; orden: Orden }[] {
  const todas: { label: string; orden: Orden }[] = [
    { label: "¿Cómo va el día?", orden: { herramienta: "resumen" } },
    { label: "Citas de mañana", orden: { herramienta: "agenda", fecha: sumarDias(hoyISO(), 1) } },
    { label: "Dar una cita", orden: { herramienta: "agendar" } },
    { label: "Recordar las citas de mañana", orden: { herramienta: "sin_confirmar" } },
    { label: "¿Cuánto entró este mes?", orden: { herramienta: "ingresos" } },
    { label: "¿Quién debe?", orden: { herramienta: "deudas" } },
    { label: "¿Quiénes dejaron de venir?", orden: { herramienta: "recuperar" } },
    { label: "¿Qué hay que comprar?", orden: { herramienta: "inventario" } },
  ];
  return todas.filter((x) => !PERMISO[x.orden.herramienta] || permitido(u, PERMISO[x.orden.herramienta]!));
}

export async function ejecutar(c: Contexto, o: Orden): Promise<Respuesta | null> {
  const p = PERMISO[o.herramienta];
  if (p && !permitido(c.u, p)) return { texto: o.herramienta === "ingresos" ? "Los totales de la clínica sólo los ve la administración." : "Tu usuario no tiene permiso para eso." };
  switch (o.herramienta) {
    case "agenda": return agenda(c, o);
    case "huecos": return huecos(c, o);
    case "agendar": return agendar(c, o);
    case "llego":
    case "confirmar":
    case "cancelar": return cambiarCita(c, { ...o, herramienta: o.herramienta });
    case "sin_confirmar": return sinConfirmar(c, o);
    case "proxima_cita": return proximaCita(c, o);
    case "paciente": return paciente(c, o);
    case "deudas": return deudas(c, o);
    case "recuperar": return recuperar();
    case "cumpleanos": return cumpleanos();
    case "inventario": return inventario(c);
    case "ingresos": return ingresos(o);
    case "resumen": return resumen(c);
    case "tarea": return tarea(c, o);
    case "mensaje": return mensaje(c, o);
    case "ayuda": return responderAyuda(c);
  }
}

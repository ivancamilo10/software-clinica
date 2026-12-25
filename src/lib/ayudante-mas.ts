/** Funciones del agente sobre el día a día: preparar la consulta, llenar la agenda, seguimientos, paquetes, precios y gastos. Nada se guarda aquí: se devuelve por confirmar. */
import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizar } from "./asistente-nlu";
import { elDia, enlaceWa, MAX, nombrado, permitido, plural, primero, resolverPaciente, type Contexto } from "./ayudante-base";
import { leerGasto, leerPacienteNuevo, posiblesNombres, serviciosEn, type Fila, type Herramienta, type Orden, type Respuesta } from "./ayudante-nlu";
import { getNotas, tareasDePacientes } from "./cuenta";
import { filas } from "./facturacion";
import { diaSemana, fmtDiaISO, fmtFecha, fmtHora, fmtMoneda, hoyISO, rangoDia, sumarDias } from "./fechas";
import { getHuecosConCandidatos, getListaEspera, getPorConfirmar } from "./huecos";
import { getManana } from "./manana";
import { corregir } from "./ortografia";
import { disponibles, packsDePaciente, packsEnCurso } from "./packs";
import type { Permiso } from "./permisos";
import { listPresupuestos } from "./presupuestos";
import { getAgenda } from "./queries";
import { getEsperandoRespuesta, getPorContactar, getPorRevisar } from "./seguimiento";
import { finDeMes, moverMes, nombreMes } from "./tablero";
import { getTarifario } from "./tarifas";

const { turnos, pacientes, servicios, profesionales } = schema;
type Funcion = (c: Contexto, o: Orden) => Promise<Respuesta>;

export const PERMISO_MAS: Partial<Record<Herramienta, Permiso>> = {
  siguiente: "agenda",
  historial: "agenda",
  sesiones: "packs",
  precio: "pacientes",
  liberadas: "agendar",
  espera: "agendar",
  riesgo: "agendar",
  seguimiento: "tareas",
  firmas: "consentimientos",
  semana: "agenda",
  estadisticas: "agenda",
  presupuestos: "presupuestos",
  no_vino: "agenda",
  alerta: "tareas",
  tarea_hecha: "tareas",
  gasto: "egresos",
  bloquear: "disponibilidad",
  nuevo_paciente: "editarPaciente",
};

const POR_ATENDER = ["en_sala", "confirmado", "pendiente"];
const mayuscula = (t: string) => t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
const nombreSql = sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`;

/** Avisos fijos que el equipo dejó en la ficha. */
const avisos = async (c: Contexto, pacienteId: number): Promise<Fila[]> => (permitido(c.u, "tareas") ? (await getNotas(pacienteId)).alertas.map((a) => ({ titulo: "Aviso del equipo", detalle: a.n.texto })) : []);

/** Lo que conviene saber antes de abrirle la puerta. Las alergias sólo salen a quien lo va a atender (lo decide getManana). */
async function siguiente(c: Contexto, o: Orden): Promise<Respuesta> {
  let pacienteId: number | undefined;
  if (await nombrado(c, o)) {
    const rp = await resolverPaciente(c, o);
    if ("r" in rp) return rp.r;
    pacienteId = rp.p.id;
  }
  const citas = (await getAgenda(hoyISO(), c.sede.id)).filter((t) => (pacienteId ? t.pacienteId === pacienteId : !c.u.profesionalId || t.profesionalId === c.u.profesionalId));
  // Primero quien ya está esperando; luego, por hora.
  const t = citas.filter((x) => POR_ATENDER.includes(x.estado)).sort((a, b) => Number(b.estado === "en_sala") - Number(a.estado === "en_sala") || a.inicio.getTime() - b.inicio.getTime())[0];
  if (!t) {
    if (pacienteId) return historial(c, { herramienta: "historial", pacienteId });
    return { texto: citas.length ? "Ya atendiste a todos los de hoy." : "No hay citas para hoy.", opciones: [{ label: "Citas de mañana", orden: { herramienta: "agenda", fecha: sumarDias(hoyISO(), 1) } }] };
  }
  c.memoria = { ...c.memoria, pacienteId: t.pacienteId };
  const [{ fichas }, notas] = await Promise.all([getManana(c.u, c.sede.id), avisos(c, t.pacienteId)]);
  return {
    texto: `${pacienteId ? "" : "Sigue "}${t.paciente}, ${fmtHora(t.inicio)}, ${t.servicio ?? "Consulta"}. ${t.estado === "en_sala" ? "Ya está en sala." : t.estado === "confirmado" ? "Confirmó que viene." : "No ha confirmado."}`,
    filas: [...notas, ...(fichas[t.id] ?? []).map((d) => ({ titulo: d.texto }))],
    opciones: [
      { label: "Visitas anteriores", orden: { herramienta: "historial", pacienteId: t.pacienteId } },
      ...(permitido(c.u, "operarAgenda") && t.estado !== "en_sala" ? [{ label: "Ya llegó", orden: { herramienta: "llego" as const, pacienteId: t.pacienteId, turnoId: t.id } }] : []),
      ...(permitido(c.u, "fotos") ? [{ label: "Sus fotos", orden: { herramienta: "fotos" as const, pacienteId: t.pacienteId } }] : []),
    ],
    enlace: { href: `/pacientes/${t.pacienteId}`, label: "Abrir su ficha" },
  };
}

async function historial(c: Contexto, o: Orden): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o);
  if ("r" in rp) return rp.r;
  const [lista, [p], notas] = await Promise.all([
    db
      .select({ inicio: turnos.inicio, estado: turnos.estado, servicio: servicios.nombre, profesional: profesionales.nombre })
      .from(turnos)
      .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
      .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
      .where(and(eq(turnos.pacienteId, rp.p.id), inArray(turnos.estado, ["atendido", "ausente"])))
      .orderBy(desc(turnos.inicio)),
    db.select({ ultima: pacientes.ultimaAtencion }).from(pacientes).where(eq(pacientes.id, rp.p.id)),
    avisos(c, rp.p.id),
  ]);
  const vino = lista.filter((t) => t.estado === "atendido");
  const falto = lista.length - vino.length;
  const enlace = { href: `/pacientes/${rp.p.id}/citas`, label: "Ver todas sus citas" };
  const texto = vino.length
    ? `${rp.p.nombre} ha venido ${plural(vino.length, "vez", "veces")}${falto ? ` y faltó ${falto}` : ""}. La última, el ${fmtFecha(vino[0].inicio)}.`
    : p?.ultima
      ? `${rp.p.nombre} vino por última vez el ${fmtDiaISO(p.ultima).toLocaleLowerCase("es")}. Las visitas de antes de usar este software no están detalladas.`
      : `${rp.p.nombre} no ha venido todavía.${falto ? ` Faltó a ${plural(falto, "cita", "citas")}.` : ""}`;
  return {
    texto,
    filas: [...notas, ...lista.slice(0, 10).map((t) => ({ titulo: t.servicio ?? "Consulta", detalle: `${fmtFecha(t.inicio)}, ${t.profesional}${t.estado === "ausente" ? ". No vino" : ""}` }))],
    opciones: [
      { label: "Próximas citas", orden: { herramienta: "proxima_cita", pacienteId: rp.p.id } },
      ...(permitido(c.u, "packs") ? [{ label: "Sesiones que le quedan", orden: { herramienta: "sesiones" as const, pacienteId: rp.p.id } }] : []),
    ],
    enlace,
  };
}

async function sesiones(c: Contexto, o: Orden): Promise<Respuesta> {
  const hoy = hoyISO();
  const detalle = (v: Awaited<ReturnType<typeof packsEnCurso>>[number]) => `${v.pack}. Usó ${v.consumidas} de ${v.v.sesiones}${v.agendadas ? `, tiene ${v.agendadas} con cita` : ""}. Vence el ${fmtDiaISO(v.v.venceEn).toLocaleLowerCase("es")}`;
  const quedan = (v: Parameters<typeof detalle>[0]) => ({ sesiones: v.v.sesiones, consumidas: v.consumidas, agendadas: v.agendadas });
  if (await nombrado(c, o)) {
    const rp = await resolverPaciente(c, o);
    if ("r" in rp) return rp.r;
    const suyos = (await packsDePaciente(rp.p.id)).filter((v) => !v.v.anulado && v.v.venceEn >= hoy);
    if (!suyos.length) return { texto: `${rp.p.nombre} no tiene paquetes vigentes.`, enlace: { href: `/pacientes/${rp.p.id}/planes`, label: "Ver sus planes" } };
    const n = suyos.reduce((s, v) => s + Math.max(0, disponibles(quedan(v))), 0);
    return { texto: `A ${rp.p.nombre} ${n === 1 ? "le queda 1 sesión" : `le quedan ${n} sesiones`} por agendar.`, filas: suyos.map((v) => ({ titulo: v.pack, detalle: detalle(v).slice(v.pack.length + 2), valor: `Quedan ${Math.max(0, disponibles(quedan(v)))}`, href: `/packs/${v.v.id}` })) };
  }
  const lista = (await packsEnCurso()).filter((v) => disponibles(quedan(v)) > 0);
  const enlace = { href: "/packs", label: "Ver los paquetes" };
  if (!lista.length) return { texto: "Nadie tiene sesiones por agendar.", enlace };
  return { texto: `${plural(lista.length, "paquete tiene", "paquetes tienen")} sesiones por agendar. Primero el que vence antes.`, filas: lista.slice(0, 15).map((v) => ({ titulo: v.paciente, detalle: detalle(v), valor: `Quedan ${disponibles(quedan(v))}`, href: `/packs/${v.v.id}` })), enlace };
}

async function precio(c: Contexto, o: Orden): Promise<Respuesta> {
  const todos = (await getTarifario(null, hoyISO())).filter((x) => x.s.activo).map((x) => ({ ...x, nombre: x.s.nombre }));
  if (!todos.length) return { texto: "Todavía no hay servicios registrados.", enlace: permitido(c.u, "convenios") ? { href: "/convenios/servicios", label: "Agregar servicios" } : undefined };
  const uno = o.servicioId ? todos.filter((x) => x.s.id === o.servicioId) : serviciosEn(o.servicio ?? c.frase, todos);
  const valor = (x: (typeof todos)[number]) => (x.vigente ? fmtMoneda(Number(x.vigente.precio)) : "Sin precio");
  if (uno.length === 1) {
    const { s, vigente, proxima } = uno[0];
    return {
      texto: vigente ? `${s.nombre} cuesta ${valor(uno[0])} para un paciente particular.` : `${s.nombre} todavía no tiene precio en el sistema.`,
      filas: [
        ...(s.duracion ? [{ titulo: "Dura", valor: `${s.duracion} minutos` }] : []),
        ...(proxima ? [{ titulo: "Cambia de precio", detalle: `Desde el ${fmtDiaISO(proxima.vigenteDesde).toLocaleLowerCase("es")}`, valor: fmtMoneda(Number(proxima.precio)) }] : []),
        ...(s.plantillaConsentimientoId ? [{ titulo: "Pide consentimiento firmado" }] : []),
        ...(s.preparacion ? [{ titulo: "Antes de la cita", detalle: s.preparacion }] : []),
        ...(s.indicaciones ? [{ titulo: "Cuidados después", detalle: s.indicaciones }] : []),
      ],
      opciones: permitido(c.u, "agenda") ? [{ label: "Horas libres para este servicio", orden: { herramienta: "huecos", servicio: s.nombre } }] : undefined,
      enlace: !vigente && permitido(c.u, "convenios") ? { href: "/convenios", label: "Poner el precio" } : undefined,
    };
  }
  const lista = uno.length ? uno : todos;
  // Nombró algo que no está en la lista: se dice, en vez de mostrarla sin más.
  const otro = !uno.length && posiblesNombres(o.servicio ?? c.frase).some((w) => !/^(servicios?|tratamientos?|procedimientos?|precios?|tarifas?|lista|cuestan?|valen?|sale|cobra\w*|cual|cuales|todos)$/.test(w));
  return {
    texto: otro ? "No encontré ese servicio. Estos son los que hay, con el precio para particulares." : uno.length ? "Hay varios parecidos. Estos son los precios para particulares." : "Precios para pacientes particulares. Pregúntame por uno para ver cuánto dura y sus cuidados.",
    filas: lista.slice(0, 25).map((x) => ({ titulo: x.nombre, detalle: x.s.duracion ? `${x.s.duracion} minutos` : undefined, valor: valor(x) })),
    enlace: permitido(c.u, "convenios") ? { href: "/convenios", label: "Ver tarifas" } : undefined,
  };
}

async function liberadas(c: Contexto): Promise<Respuesta> {
  const { huecos } = await getHuecosConCandidatos(c.sede.id);
  const enlace = { href: "/huecos", label: "Escribirles y anotar la respuesta" };
  if (!huecos.length) return { texto: "No hay horas liberadas en las próximas dos semanas.", enlace: { href: "/huecos", label: "Ver la lista de espera" } };
  return {
    texto: `Se ${huecos.length === 1 ? "liberó 1 hora" : `liberaron ${huecos.length} horas`}. Debajo de cada una va a quién ofrecérsela primero.`,
    filas: huecos.slice(0, 6).map((h) => ({ titulo: `${mayuscula(elDia(hoyISO(h.inicio)))}, ${fmtHora(h.inicio)}`, detalle: h.candidatos.length ? h.candidatos.slice(0, 3).map((x) => `${x.ficha.nombre}: ${x.motivo.charAt(0).toLocaleLowerCase("es")}${x.motivo.slice(1)}`).join(". ") : "Nadie por proponer", valor: `${h.duracion} min` })),
    enlace,
  };
}

async function espera(c: Contexto, o: Orden): Promise<Respuesta> {
  const quiereAnotar = /\b(anota|agrega|pon|mete|apunta|registra|incluye|quiere|quisiera|pidio|prefiere|avisa)/.test(normalizar(c.frase));
  if (!(await nombrado(c, o)) && !quiereAnotar) {
    const lista = await getListaEspera(c.sede.id);
    return {
      texto: lista.length ? `${plural(lista.length, "paciente quiere", "pacientes quieren")} venir antes.` : "Nadie está en la lista de espera. Dime «anota a Laura en la lista de espera» y te la propongo cuando se libere una hora.",
      filas: lista.slice(0, 15).map((e) => ({ titulo: e.paciente, detalle: [e.servicio, e.nota, `desde el ${fmtFecha(new Date(e.creadoEn))}`].filter(Boolean).join(", "), href: `/pacientes/${e.pacienteId}` })),
      enlace: { href: "/huecos", label: "Ver huecos por llenar" },
    };
  }
  const rp = await resolverPaciente(c, o, "¿A quién anoto en la lista de espera?");
  if ("r" in rp) return rp.r;
  const s = serviciosEn(o.servicio ?? c.frase, await db.select({ id: servicios.id, nombre: servicios.nombre }).from(servicios).where(eq(servicios.activo, true)));
  const servicio = s.length === 1 ? s[0] : undefined;
  return { texto: "Cuando se libere una hora, saldrá de primera para ofrecérsela.", confirmar: { titulo: rp.p.nombre, lineas: [servicio?.nombre ?? "Cualquier servicio", "Quiere venir antes"], boton: "Anotar en la lista", accion: { tipo: "espera", pacienteId: rp.p.id, servicioId: servicio?.id } } };
}

async function riesgo(c: Contexto): Promise<Respuesta> {
  const lista = await getPorConfirmar(c.sede.id);
  if (!lista.length) return { texto: "En los próximos 7 días no hay citas sin confirmar de personas que suelan faltar.", opciones: [{ label: "Sin confirmar mañana", orden: { herramienta: "sin_confirmar" } }] };
  return {
    texto: `Conviene llamar a ${plural(lista.length, "paciente", "pacientes")}: no han confirmado y ya faltaron antes.`,
    filas: lista.slice(0, 15).map((t) => ({
      titulo: t.paciente,
      detalle: `${mayuscula(elDia(hoyISO(t.inicio)))}, ${fmtHora(t.inicio)}. Faltó ${t.faltas} de ${plural(t.cerradas, "cita", "citas")} este año${t.telefono ? `. ${t.telefono}` : ". Sin teléfono"}`,
      href: `/pacientes/${t.pacienteId}`,
      whatsapp: t.autoriza ? enlaceWa(t.telefono, `Hola ${primero(t.paciente)}, te recordamos tu cita ${elDia(hoyISO(t.inicio))} a las ${fmtHora(t.inicio)} en ${c.sede.nombre}. ¿Nos confirmas que vienes?`) : undefined,
    })),
  };
}

async function seguimiento(c: Contexto): Promise<Respuesta> {
  const [contactar, revisar, esperando] = await Promise.all([getPorContactar(), getPorRevisar(), getEsperandoRespuesta()]);
  // Como en el resumen de la mañana: cada médico ve los avisos de sus pacientes.
  const suyos = c.u.rol === "medico" ? revisar.filter((r) => r.profesionalId === c.u.profesionalId) : revisar;
  const enlace = { href: "/seguimiento", label: "Escribirles y anotar qué contestan" };
  if (!contactar.length && !suyos.length) return { texto: `Hoy no toca escribirle a nadie.${esperando.length ? ` ${plural(esperando.length, "paciente no ha", "pacientes no han")} contestado todavía.` : ""}`, enlace: { href: "/seguimiento", label: "Ver los seguimientos" } };
  return {
    texto: [suyos.length && `${plural(suyos.length, "paciente necesita", "pacientes necesitan")} que la doctora los revise`, contactar.length && `${contactar.length === 1 ? "hay 1 paciente a quien" : `hay ${contactar.length} pacientes a quienes`} preguntarle cómo sigue`].filter((x) => !!x).map((x, i) => (i ? x : mayuscula(String(x)))).join(" y ") + ".",
    filas: [
      ...suyos.slice(0, 8).map((r) => ({ titulo: r.paciente, detalle: `Por revisar${r.servicio ? `, ${r.servicio}` : ""}`, href: `/pacientes/${r.pacienteId}` })),
      ...contactar.slice(0, 12).map((p) => ({ titulo: p.paciente, detalle: `${p.servicio}, hace ${plural(p.dia, "día", "días")}${p.canal ? "" : ". No autorizó mensajes: hay que llamar"}`, href: `/pacientes/${p.pacienteId}` })),
    ],
    enlace,
  };
}

async function firmas(c: Contexto, o: Orden): Promise<Respuesta> {
  const fecha = o.fecha ?? hoyISO();
  const { inicio, fin } = rangoDia(fecha);
  const lista = filas<{ pacienteId: number; paciente: string; servicio: string; inicio: string }>(
    await db.execute(sql`
      select p.id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, s.nombre as servicio, t.inicio
      from turnos t join pacientes p on p.id = t.paciente_id join servicios s on s.id = t.servicio_id and s.plantilla_consentimiento_id is not null
      where t.sede_id = ${c.sede.id} and t.inicio >= ${inicio.toISOString()} and t.inicio < ${fin.toISOString()} and t.estado in ('pendiente', 'confirmado', 'en_sala', 'en_atencion')
        and not exists (select 1 from consentimientos_firmados cf where cf.turno_id = t.id and cf.decision = 'acepta')
      order by t.inicio limit 40`),
  );
  if (!lista.length) return { texto: `No falta ningún consentimiento ${elDia(fecha)}.`, opciones: o.fecha ? undefined : [{ label: "¿Y mañana?", orden: { herramienta: "firmas", fecha: sumarDias(hoyISO(), 1) } }] };
  return { texto: `${lista.length === 1 ? "Falta 1 consentimiento" : `Faltan ${lista.length} consentimientos`} por firmar ${elDia(fecha)}.`, filas: lista.map((t) => ({ titulo: t.paciente, detalle: `${fmtHora(new Date(t.inicio))}, ${t.servicio}`, href: `/pacientes/${t.pacienteId}/consentimiento` })) };
}

async function semana(c: Contexto, o: Orden): Promise<Respuesta> {
  const desde = o.fecha ?? hoyISO();
  const hasta = sumarDias(desde, 7 - (diaSemana(desde) || 7)); // hasta el domingo
  const lista = await db
    .select({ inicio: turnos.inicio, estado: turnos.estado })
    .from(turnos)
    .where(and(eq(turnos.sedeId, c.sede.id), gte(turnos.inicio, rangoDia(desde).inicio), lt(turnos.inicio, rangoDia(hasta).fin), sql`${turnos.estado} not in ('cancelado', 'reprogramado')`));
  const dias: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) dias.push(d);
  return {
    texto: lista.length ? `Hay ${plural(lista.length, "cita", "citas")} ${desde === hoyISO() ? "de hoy al domingo" : "la próxima semana"}.` : `No hay citas ${desde === hoyISO() ? "de hoy al domingo" : "la próxima semana"}.`,
    filas: dias.map((d) => {
      const suyas = lista.filter((t) => hoyISO(t.inicio) === d);
      const sin = suyas.filter((t) => t.estado === "pendiente" && t.inicio > new Date()).length;
      return { titulo: mayuscula(d === desde && desde === hoyISO() ? "hoy" : fmtDiaISO(d)), detalle: sin ? `${sin} sin confirmar` : undefined, valor: suyas.length ? plural(suyas.length, "cita", "citas") : "Libre", href: `/agenda?fecha=${d}` };
    }),
    opciones: desde === hoyISO() ? [{ label: "La próxima semana", orden: { herramienta: "semana", fecha: sumarDias(hasta, 1) } }] : undefined,
  };
}

/** Cuántos vinieron, sin dinero: lo puede ver quien ve la agenda. */
async function estadisticas(c: Contexto, o: Orden): Promise<Respuesta> {
  const mes = o.mes ?? hoyISO().slice(0, 7);
  if (mes > hoyISO().slice(0, 7)) return { texto: "Ese mes todavía no empieza." };
  const rango = (m: string) => sql`t.inicio >= ${rangoDia(`${m}-01`).inicio.toISOString()} and t.inicio < ${rangoDia(finDeMes(m)).fin.toISOString()} and t.sede_id = ${c.sede.id}`;
  const cuenta = async (m: string) =>
    filas<{ atendidas: number; personas: number; faltaron: number; canceladas: number; nuevos: number }>(
      await db.execute(sql`select count(*) filter (where t.estado = 'atendido')::int as atendidas, count(distinct t.paciente_id) filter (where t.estado = 'atendido')::int as personas, count(*) filter (where t.estado = 'ausente')::int as faltaron,
        count(*) filter (where t.estado = 'cancelado')::int as canceladas,
        count(distinct t.paciente_id) filter (where t.estado = 'atendido' and p.ultima_atencion is null and not exists (select 1 from turnos v where v.paciente_id = t.paciente_id and v.estado = 'atendido' and v.inicio < ${rangoDia(`${m}-01`).inicio.toISOString()}))::int as nuevos
        from turnos t join pacientes p on p.id = t.paciente_id where ${rango(m)}`),
    )[0];
  const [este, antes, pedidos] = await Promise.all([
    cuenta(mes),
    cuenta(moverMes(mes, -1)),
    db.execute(sql`select s.nombre, count(*)::int as n from turnos t join servicios s on s.id = t.servicio_id where ${rango(mes)} and t.estado = 'atendido' group by s.nombre order by n desc, s.nombre limit 5`).then((r) => filas<{ nombre: string; n: number }>(r)),
  ]);
  const cerradas = este.atendidas + este.faltaron;
  return {
    texto: `En ${nombreMes(mes).toLocaleLowerCase("es")}${mes === hoyISO().slice(0, 7) ? ", hasta hoy," : ""} se atendieron ${plural(este.atendidas, "cita", "citas")} de ${plural(este.personas, "paciente", "pacientes")} en ${c.sede.nombre}.`,
    filas: [
      { titulo: "Pacientes nuevos", valor: String(este.nuevos) },
      { titulo: "Faltaron", detalle: cerradas ? `Vino el ${Math.round((este.atendidas / cerradas) * 100)} % de los que tenían cita` : undefined, valor: String(este.faltaron) },
      { titulo: "Cancelaron", valor: String(este.canceladas) },
      { titulo: `Todo ${nombreMes(moverMes(mes, -1)).toLocaleLowerCase("es")}`, detalle: "Citas atendidas el mes anterior", valor: String(antes.atendidas) },
      ...pedidos.map((s, i) => ({ titulo: s.nombre, detalle: i ? undefined : "Lo que más se hizo", valor: plural(s.n, "vez", "veces") })),
    ],
  };
}

async function presupuestos(c: Contexto, o: Orden): Promise<Respuesta> {
  let pacienteId: number | undefined;
  let de = "";
  if (await nombrado(c, o)) {
    const rp = await resolverPaciente(c, o);
    if ("r" in rp) return rp.r;
    pacienteId = rp.p.id;
    de = ` de ${rp.p.nombre}`;
  }
  const lista = (await listPresupuestos({ pacienteId })).filter((x) => (pacienteId ? x.p.estado !== "anulado" : x.p.estado === "enviado" || x.p.estado === "borrador"));
  const enlace = { href: "/presupuestos", label: "Ver los presupuestos" };
  if (!lista.length) return { texto: pacienteId ? `No hay presupuestos${de}.` : "No hay presupuestos esperando respuesta.", enlace };
  const ESTADOS: Record<string, string> = { borrador: "Sin enviar", enviado: "Esperando respuesta", aceptado: "Aceptado", rechazado: "Rechazado" };
  return { texto: pacienteId ? `${plural(lista.length, "presupuesto", "presupuestos")}${de}.` : `${plural(lista.length, "presupuesto está", "presupuestos están")} sin respuesta.`, filas: lista.slice(0, 15).map((x) => ({ titulo: pacienteId ? x.p.titulo : x.paciente, detalle: [pacienteId ? null : x.p.titulo, x.vencido ? "Vencido" : ESTADOS[x.p.estado], fmtFecha(x.p.creadoEn)].filter(Boolean).join(", "), valor: fmtMoneda(x.total), href: `/presupuestos/${x.p.id}` })), enlace };
}

async function noVino(c: Contexto, o: Orden): Promise<Respuesta> {
  const fecha = o.fecha ?? hoyISO();
  const { inicio, fin } = rangoDia(fecha);
  if (!(await nombrado(c, o))) {
    const lista = await db
      .select({ id: pacientes.id, nombre: nombreSql, inicio: turnos.inicio, servicio: servicios.nombre, tel: sql<string | null>`coalesce(${pacientes.telefonoWhatsapp}, ${pacientes.telefono})`, canal: pacientes.canalRecordatorio })
      .from(turnos)
      .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
      .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
      .where(and(eq(turnos.sedeId, c.sede.id), eq(turnos.estado, "ausente"), gte(turnos.inicio, inicio), lt(turnos.inicio, fin)))
      .orderBy(asc(turnos.inicio));
    if (!lista.length) return { texto: `No hay nadie marcado como que faltó ${elDia(fecha)}.` };
    const escribe = permitido(c.u, "tareas");
    return { texto: `${plural(lista.length, "paciente no vino", "pacientes no vinieron")} ${elDia(fecha)}.`, filas: lista.map((t) => ({ titulo: t.nombre, detalle: `${fmtHora(t.inicio)}, ${t.servicio ?? "Consulta"}`, href: `/pacientes/${t.id}`, whatsapp: escribe && t.canal ? enlaceWa(t.tel, `Hola ${primero(t.nombre)}, te esperábamos en ${c.sede.nombre} y no pudimos verte. ¿Quieres que te demos otra cita?`) : undefined })) };
  }
  if (!permitido(c.u, "operarAgenda")) return { texto: "Tu usuario no tiene permiso para eso." };
  const rp = await resolverPaciente(c, o);
  if ("r" in rp) return rp.r;
  const lista = await db
    .select({ id: turnos.id, inicio: turnos.inicio, servicio: servicios.nombre })
    .from(turnos)
    .leftJoin(servicios, eq(turnos.servicioId, servicios.id))
    .where(and(eq(turnos.pacienteId, rp.p.id), eq(turnos.sedeId, c.sede.id), inArray(turnos.estado, ["pendiente", "confirmado"]), gte(turnos.inicio, inicio), lt(turnos.inicio, fin), lt(turnos.inicio, new Date()), o.turnoId ? eq(turnos.id, o.turnoId) : undefined))
    .orderBy(asc(turnos.inicio));
  if (!lista.length) return { texto: `${rp.p.nombre} no tiene una cita ${elDia(fecha)} cuya hora ya haya pasado.`, opciones: [{ label: "Cancelar su próxima cita", orden: { herramienta: "cancelar", pacienteId: rp.p.id } }] };
  if (lista.length > 1) return { texto: `¿Cuál cita de ${rp.p.nombre}?`, opciones: lista.map((t) => ({ label: `${fmtHora(t.inicio)} · ${t.servicio ?? "Consulta"}`, orden: { ...o, paciente: undefined, pacienteId: rp.p.id, turnoId: t.id } })) };
  return { texto: "Queda como una falta en su historial de citas.", confirmar: { titulo: rp.p.nombre, lineas: [lista[0].servicio ?? "Consulta", `${mayuscula(elDia(fecha))}, ${fmtHora(lista[0].inicio)}`], boton: "Marcar que no vino", accion: { tipo: "estado", turnoId: lista[0].id, estado: "ausente" } } };
}

async function alerta(c: Contexto, o: Orden): Promise<Respuesta> {
  const rp = await resolverPaciente(c, o, "¿En la ficha de qué paciente pongo el aviso?");
  if ("r" in rp) return rp.r;
  if (!o.texto) return { texto: `¿Qué debe saber el equipo de ${rp.p.nombre}?`, espera: { campo: "texto", orden: { ...o, paciente: undefined, pacienteId: rp.p.id } } };
  const texto = mayuscula(o.texto).slice(0, 300);
  return { texto: "Lo verá todo el equipo al abrir su ficha. Lo médico va en la historia, no aquí.", confirmar: { titulo: rp.p.nombre, lineas: [texto], boton: "Poner el aviso", accion: { tipo: "alerta", pacienteId: rp.p.id, texto } } };
}

async function tareaHecha(c: Contexto, o: Orden): Promise<Respuesta> {
  let lista: { id: number; paciente: string; texto: string; para: string | null }[];
  if (await nombrado(c, o)) {
    const rp = await resolverPaciente(c, o);
    if ("r" in rp) return rp.r;
    lista = (await getNotas(rp.p.id)).tareas.map((t) => ({ id: t.n.id, paciente: rp.p.nombre, texto: t.n.texto, para: t.n.para }));
    if (!lista.length) return { texto: `${rp.p.nombre} no tiene tareas por hacer.` };
  } else lista = (await tareasDePacientes()).map((t) => ({ id: t.n.id, paciente: t.paciente, texto: t.n.texto, para: t.n.para }));
  const una = o.notaId ? lista.find((t) => t.id === o.notaId) : lista.length === 1 ? lista[0] : undefined;
  if (una) return { texto: "¿Ya quedó?", confirmar: { titulo: una.paciente, lineas: [una.texto, ...(una.para ? [`Era para ${elDia(una.para)}`] : [])], boton: "Marcar como hecha", accion: { tipo: "hecha", notaId: una.id } } };
  if (!lista.length) return { texto: "No hay tareas de pacientes por hacer esta semana.", enlace: { href: "/tareas", label: "Ver tareas" } };
  return { texto: "¿Cuál quedó hecha?", opciones: lista.slice(0, MAX).map((t) => ({ label: `${t.paciente}: ${t.texto.length > 60 ? `${t.texto.slice(0, 57)}…` : t.texto}`, orden: { herramienta: "tarea_hecha", notaId: t.id } })), enlace: { href: "/tareas", label: "Ver todas" } };
}

const CATEGORIA: Record<string, string> = { insumos: "Insumos", servicios: "Servicios públicos y aseo", arriendo: "Arriendo", nomina: "Nómina", honorarios: "Honorarios", mantenimiento: "Mantenimiento", impuestos: "Impuestos", otros: "Otros" };

async function gasto(_: Contexto, o: Orden): Promise<Respuesta> {
  // Si contestó la pregunta de abajo, el gasto completo viene en el texto.
  const g: Orden = o.monto ? o : { ...o, ...leerGasto(o.texto ?? "") };
  if (!g.monto || !g.texto) return { texto: "Escríbelo con el valor y en qué se gastó, por ejemplo «80 mil en guantes por transferencia».", espera: { campo: "texto", orden: { herramienta: "gasto" } } };
  if (!g.metodo) return { texto: `${g.texto}, ${fmtMoneda(g.monto)}. ¿Cómo se pagó?`, opciones: (["efectivo", "transferencia", "tarjeta"] as const).map((metodo) => ({ label: mayuscula(metodo), orden: { ...g, metodo } })) };
  const categoria = g.categoria && g.categoria in CATEGORIA ? g.categoria : "otros";
  return { texto: g.metodo === "efectivo" ? "Sale de la caja abierta." : "Revisa antes de guardar.", confirmar: { titulo: fmtMoneda(g.monto), lineas: [g.texto, CATEGORIA[categoria], mayuscula(g.metodo)], boton: "Registrar el gasto", accion: { tipo: "gasto", concepto: g.texto, monto: g.monto, metodo: g.metodo, categoria } } };
}

async function bloquear(c: Contexto, o: Orden): Promise<Respuesta> {
  const cuando = { ...o, fecha: undefined, hasta: undefined, hora: undefined, horaHasta: undefined };
  if (!o.fecha) return { texto: "¿Qué día no hay consulta? Por ejemplo «el viernes de 2 a 5» o «del 5 al 10 de enero».", espera: { campo: "cuando", orden: cuando } };
  const hasta = o.hasta && o.hasta >= o.fecha ? o.hasta : o.fecha;
  if (hasta < hoyISO()) return { texto: "Esa fecha ya pasó. ¿Qué día cierro?", espera: { campo: "cuando", orden: cuando } };
  const pros = await db.select({ id: profesionales.id, nombre: profesionales.nombre }).from(profesionales).where(eq(profesionales.activo, true)).orderBy(asc(profesionales.nombre));
  const pro = pros.find((p) => p.id === (o.profesionalId ?? c.u.profesionalId)) ?? (pros.length === 1 ? pros[0] : undefined);
  if (!pro) return { texto: "¿La agenda de quién?", opciones: pros.slice(0, 12).map((p) => ({ label: p.nombre, orden: { ...o, profesionalId: p.id } })) };
  const [horaDesde, horaHasta] = o.hora && o.horaHasta && o.hora < o.horaHasta ? [o.hora, o.horaHasta] : [];
  const citas = await db
    .select({ inicio: turnos.inicio, nombre: nombreSql })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .where(
      and(
        eq(turnos.profesionalId, pro.id),
        gte(turnos.inicio, rangoDia(o.fecha).inicio),
        lt(turnos.inicio, rangoDia(hasta).fin),
        inArray(turnos.estado, ["pendiente", "confirmado"]),
        horaDesde ? sql`to_char(${turnos.inicio} at time zone 'America/Bogota', 'HH24:MI') < ${horaHasta} and to_char((${turnos.inicio} + ${turnos.duracion} * interval '1 minute') at time zone 'America/Bogota', 'HH24:MI') > ${horaDesde}` : undefined,
      ),
    )
    .orderBy(asc(turnos.inicio));
  const horas = !horaDesde ? "Todo el día" : horaDesde === "00:00" ? "Por la mañana" : horaHasta === "23:59" ? "Por la tarde" : `De ${horaDesde} a ${horaHasta}`;
  return {
    texto: citas.length ? `Ojo: ya hay ${plural(citas.length, "cita", "citas")} en ese tiempo. No se cancelan solas; hay que moverlas.` : "Nadie podrá tomar cita en ese tiempo, ni por WhatsApp.",
    filas: citas.slice(0, 8).map((t) => ({ titulo: t.nombre, detalle: `${fmtFecha(t.inicio)}, ${fmtHora(t.inicio)}` })),
    confirmar: { titulo: pro.nombre, lineas: [hasta === o.fecha ? fmtDiaISO(o.fecha) : `Del ${fmtDiaISO(o.fecha).toLocaleLowerCase("es")} al ${fmtDiaISO(hasta).toLocaleLowerCase("es")}`, horas], boton: "Cerrar la agenda", accion: { tipo: "bloqueo", profesionalId: pro.id, desde: o.fecha, hasta, horaDesde, horaHasta, motivo: "Sin consulta" } },
  };
}

async function nuevoPaciente(c: Contexto, o: Orden): Promise<Respuesta> {
  // El verbo puede venir mal escrito («rejistra»); el nombre se toma tal como lo escribieron.
  const p = leerPacienteNuevo((o.texto ?? c.original ?? c.frase).replace(/^\s*\S+/, (w) => (/^(registra|crea|inscribe|agrega|ingresa)r?$/.test(corregir(w.toLowerCase())) ? "registra" : w)));
  if (!p) return { texto: "Escríbeme el nombre completo, el documento y el celular. Por ejemplo «Laura Gómez Ruiz, cédula 1045678901, celular 3001234567».", espera: { campo: "texto", orden: { herramienta: "nuevo_paciente" } }, enlace: { href: "/pacientes/nuevo", label: "Llenar el formulario" } };
  const [ya] = await db.select({ id: pacientes.id, nombre: nombreSql }).from(pacientes).where(eq(pacientes.documento, p.documento));
  if (ya) return { texto: `Ese documento ya es de ${ya.nombre}.`, enlace: { href: `/pacientes/${ya.id}`, label: "Abrir su ficha" } };
  return {
    texto: "Revisa que el nombre y los apellidos quedaron en su lugar. Lo demás se completa en su ficha.",
    confirmar: { titulo: `${p.nombres} ${p.apellidos}`, lineas: [`Nombres: ${p.nombres}`, `Apellidos: ${p.apellidos}`, `${p.tipoDocumento} ${p.documento}`, p.telefono ? `Celular ${p.telefono}` : "Sin celular"], boton: "Registrar al paciente", accion: { tipo: "paciente", ...p } },
  };
}

export const MAS: Partial<Record<Herramienta, Funcion>> = { siguiente, historial, sesiones, precio, liberadas, espera, riesgo, seguimiento, firmas, semana, estadisticas, presupuestos, no_vino: noVino, alerta, tarea_hecha: tareaHecha, gasto, bloquear, nuevo_paciente: nuevoPaciente };

/** Todo lo que sabe hacer, por temas. Cada opción se prueba tocándola. */
export const CATALOGO: { titulo: string; opciones: { label: string; orden: Orden }[] }[] = [
  {
    titulo: "Agenda",
    opciones: [
      { label: "Citas de hoy", orden: { herramienta: "agenda" } },
      { label: "Cómo viene la semana", orden: { herramienta: "semana" } },
      { label: "Quién está esperando", orden: { herramienta: "sala" } },
      { label: "Dar una cita", orden: { herramienta: "agendar" } },
      { label: "Mover una cita", orden: { herramienta: "reprogramar" } },
      { label: "Cancelar una cita", orden: { herramienta: "cancelar" } },
      { label: "Horas libres", orden: { herramienta: "huecos" } },
      { label: "Quién no vino hoy", orden: { herramienta: "no_vino" } },
      { label: "Cerrar un día", orden: { herramienta: "bloquear" } },
    ],
  },
  {
    titulo: "Llenar la agenda",
    opciones: [
      { label: "Horas que se liberaron", orden: { herramienta: "liberadas" } },
      { label: "Lista de espera", orden: { herramienta: "espera" } },
      { label: "Recordar las citas de mañana", orden: { herramienta: "sin_confirmar" } },
      { label: "Quién suele faltar", orden: { herramienta: "riesgo" } },
      { label: "Quiénes dejaron de venir", orden: { herramienta: "recuperar" } },
    ],
  },
  {
    titulo: "Pacientes",
    opciones: [
      { label: "Preparar al que sigue", orden: { herramienta: "siguiente" } },
      { label: "Buscar una ficha", orden: { herramienta: "paciente" } },
      { label: "Registrar uno nuevo", orden: { herramienta: "nuevo_paciente" } },
      { label: "Visitas anteriores", orden: { herramienta: "historial" } },
      { label: "Consentimientos que faltan", orden: { herramienta: "firmas" } },
      { label: "A quién preguntarle cómo sigue", orden: { herramienta: "seguimiento" } },
      { label: "Escribirle a alguien", orden: { herramienta: "mensaje" } },
      { label: "Poner un aviso en su ficha", orden: { herramienta: "alerta" } },
      { label: "Cumpleaños", orden: { herramienta: "cumpleanos" } },
    ],
  },
  {
    titulo: "Dinero y productos",
    opciones: [
      { label: "Precios de los servicios", orden: { herramienta: "precio" } },
      { label: "Quién debe", orden: { herramienta: "deudas" } },
      { label: "Sesiones por agendar", orden: { herramienta: "sesiones" } },
      { label: "Presupuestos sin respuesta", orden: { herramienta: "presupuestos" } },
      { label: "Registrar un gasto", orden: { herramienta: "gasto" } },
      { label: "Qué hay que comprar", orden: { herramienta: "inventario" } },
      { label: "Cuánto entró este mes", orden: { herramienta: "ingresos" } },
    ],
  },
  {
    titulo: "El equipo",
    opciones: [
      { label: "Cómo va el día", orden: { herramienta: "resumen" } },
      { label: "Pacientes atendidos este mes", orden: { herramienta: "estadisticas" } },
      { label: "Crear una tarea", orden: { herramienta: "tarea" } },
      { label: "Marcar una tarea hecha", orden: { herramienta: "tarea_hecha" } },
    ],
  },
];

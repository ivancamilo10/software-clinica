"use server";

/**
 * Server Actions: todas las escrituras a la base pasan por aquí.
 * Cada acción empieza con `requerir(permiso)`: verifica sesión y rol en el servidor.
 * (Las Server Actions son endpoints POST públicos: ocultar un botón NO es seguridad.)
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { desdeInputLocal, hoyISO } from "./fechas";
import { formToObject, idsDe, primerError, type ActionState } from "./action-state";
import { esDePrueba } from "./prueba";
import { gastarSaldo } from "./saldo";
import { requerir } from "./auth";
import { puedeOperarEnSede, requerirSede } from "./sede";
import { reservar } from "./reservas";
import { enviarIndicaciones } from "./indicaciones";
import { ErrorServicio } from "./modos";
import { getCajaAbierta } from "./caja";
import { accesoHC, auditar, ipActual } from "./hc";
import {
  CAUSAS_EXTERNAS,
  escribirAntecedentesHC,
  escribirAnamnesis,
  escribirExamenFisico,
  FINALIDADES,
  TIPOS_DIAGNOSTICO,
} from "./hc-plantilla";
import { cancelarRecordatorios, normalizarCelular, VERSION_CONSENTIMIENTO } from "./recordatorios";
import { codigos, CODIGOS_DOCUMENTO, DISCAPACIDADES, ESTADOS_CIVILES, ETNIAS, IDENTIDADES_GENERO, REGIMENES, ZONAS_RESIDENCIA } from "./hc-legal";

const { pacientes, profesionales, turnos, consultas, pagos, estadoTurno, profesionalSedes, especialidades, borradoresIa, cie10 } = schema;

const optStr = z.string().max(500).optional();
const optInt = z.coerce.number().int().optional();

/* ───────────── Pacientes ───────────── */

const PacienteSchema = z.object({
  id: optInt,
  nombres: z.string().min(2, "mínimo 2 letras").max(80),
  apellidos: z.string().min(2, "mínimo 2 letras").max(80),
  resideColombia: z.enum(["si", "no"]).optional(),
  numeroHijos: z.coerce.number().int().min(0).max(99).optional(),
  tipoDocumento: z.enum(CODIGOS_DOCUMENTO).default("CC"),
  documento: z.string().regex(/^[A-Za-z0-9-]{4,30}$/, "solo letras, números o guion (4–30)"),
  fechaNacimiento: z.iso.date().optional(),
  sexo: z.enum(["F", "M", "O"]).optional(),
  telefono: optStr,
  email: z.email("correo inválido").optional(),
  direccion: optStr,
  planId: z.coerce.number().int().positive().optional(), // vacío = particular
  numeroAfiliado: optStr,
  grupoSanguineo: z.enum(["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]).optional(),
  alergias: optStr,
  antecedentes: z.string().max(2000).optional(),
  canalRecordatorio: z.enum(["email", "whatsapp"]).optional(), // vacío = no quiere recordatorios
  telefonoWhatsapp: z.string().max(30).optional(),
  municipio: z.string().max(80).optional(),
  municipioCodigo: z.string().regex(/^\d{5}$/, "código DANE de 5 dígitos (Barranquilla: 08001)").optional(),
  ocupacion: z.string().max(80).optional(),
  estadoCivil: z.enum(codigos(ESTADOS_CIVILES)).optional(),
  regimen: z.enum(codigos(REGIMENES)).optional(),
  zona: z.enum(codigos(ZONAS_RESIDENCIA)).optional(),
  identidadGenero: z.enum(codigos(IDENTIDADES_GENERO)).optional(),
  etnia: z.enum(codigos(ETNIAS)).optional(),
  discapacidad: z.enum(codigos(DISCAPACIDADES)).optional(),
  fototipo: z.coerce.number().int().min(1).max(6).optional(),
  emergenciaNombre: z.string().max(120).optional(),
  emergenciaTelefono: z.string().max(30).optional(),
  emergenciaParentesco: z.string().max(40).optional(),
  autoriza: z.literal("on").optional(),
});

export async function guardarPaciente(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("editarPaciente");
  const valores = formToObject(fd);
  if (valores.primerApellido !== undefined || valores.segundoApellido !== undefined) {
    valores.apellidos = [valores.primerApellido, valores.segundoApellido].filter(Boolean).join(" ");
  }
  const parsed = PacienteSchema.safeParse(valores);
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, autoriza, resideColombia, ...datosPaciente } = parsed.data;
  const data = { ...datosPaciente, resideColombia: resideColombia === "si" ? true : resideColombia === "no" ? false : null };
  const canal = data.canalRecordatorio ?? null;
  if (canal === "email" && !data.email) return { error: "Para recordatorios por correo falta el correo del paciente." };
  if (canal === "whatsapp" && !normalizarCelular(data.telefonoWhatsapp ?? data.telefono)) return { error: "Para WhatsApp hace falta un celular válido: 10 dígitos, o con + e indicativo si es de otro país." };
  const [antes] = id ? await db.select({ canal: pacientes.canalRecordatorio }).from(pacientes).where(eq(pacientes.id, id)) : [];
  const cambiaCanal = (antes?.canal ?? null) !== canal;
  if (cambiaCanal && canal && !autoriza) return { error: "Marca que el paciente autorizó recibir recordatorios (queda registrado)." };

  const [dup] = await db
    .select({ id: pacientes.id })
    .from(pacientes)
    .where(and(eq(pacientes.documento, data.documento), id ? ne(pacientes.id, id) : undefined));
  if (dup) return { error: "Ya existe un paciente con ese número de documento." };

  const vacios = { resideColombia: null, numeroHijos: null, fechaNacimiento: null, sexo: null, telefono: null, email: null, direccion: null, planId: null, numeroAfiliado: null, grupoSanguineo: null, alergias: null, antecedentes: null, canalRecordatorio: null, telefonoWhatsapp: null, municipio: null, municipioCodigo: null, ocupacion: null, estadoCivil: null, regimen: null, zona: null, identidadGenero: null, etnia: null, discapacidad: null, fototipo: null, emergenciaNombre: null, emergenciaTelefono: null, emergenciaParentesco: null };
  let pacienteId = id;
  if (id) {
    await db.update(pacientes).set({ ...vacios, ...data }).where(eq(pacientes.id, id));
  } else {
    const [nuevo] = await db.insert(pacientes).values(data).returning({ id: pacientes.id });
    pacienteId = nuevo.id;
  }
  // Ley 1581: cada autorización o retiro queda registrado con fecha, versión del texto e IP.
  if (cambiaCanal && pacienteId) {
    await db.insert(schema.consentimientos).values({
      pacienteId,
      tipo: "recordatorios",
      version: VERSION_CONSENTIMIENTO,
      aceptado: !!canal,
      canal: "recepcion",
      ip: await ipActual(),
    });
  }
  revalidatePath("/pacientes");
  redirect(`/pacientes/${pacienteId}`);
}

/* ───────────── Profesionales ───────────── */

const ProfesionalSchema = z.object({
  nombre: z.string().min(3).max(120),
  especialidadId: z.coerce.number().int().positive("elige una especialidad"),
  registro: z.string("escribe el número de registro médico o tarjeta profesional").trim().min(3, "escribe el número de registro médico o tarjeta profesional").max(40),
  email: z.email("correo inválido").optional(),
  telefono: optStr,
  duracionTurno: z.coerce.number().int().min(10).max(120).default(30),
});

export async function crearProfesional(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("profesionales");
  const parsed = ProfesionalSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const sedeIds = idsDe(fd, "sedeIds");
  if (!sedeIds.length) return { error: "Elige al menos una sede donde atiende." };
  const [esp] = await db.select({ id: especialidades.id }).from(especialidades).where(eq(especialidades.id, parsed.data.especialidadId));
  if (!esp) return { error: "Especialidad no encontrada." };

  const [nuevo] = await db.insert(profesionales).values(parsed.data).returning({ id: profesionales.id });
  await db.insert(profesionalSedes).values(sedeIds.map((sedeId) => ({ profesionalId: nuevo.id, sedeId })));
  revalidatePath("/profesionales");
  redirect("/profesionales");
}

/** Cambia las sedes donde atiende un profesional (los turnos ya dados no se mueven). */
export async function actualizarSedesProfesional(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("profesionales");
  const id = Number(fd.get("id"));
  const sedeIds = idsDe(fd, "sedeIds");
  if (!id) return { error: "Profesional inválido." };
  if (!sedeIds.length) return { error: "Debe atender al menos en una sede (o desactívalo)." };
  await db.delete(profesionalSedes).where(eq(profesionalSedes.profesionalId, id));
  await db.insert(profesionalSedes).values(sedeIds.map((sedeId) => ({ profesionalId: id, sedeId })));
  revalidatePath("/profesionales");
  redirect("/profesionales");
}

export async function alternarProfesional(fd: FormData) {
  await requerir("profesionales");
  const id = Number(fd.get("id"));
  await db.update(profesionales).set({ activo: sql`not ${profesionales.activo}` }).where(eq(profesionales.id, id));
  revalidatePath("/profesionales");
}

/* ───────────── Turnos ───────────── */

const TurnoSchema = z.object({
  pacienteId: z.coerce.number().int().positive("elige un paciente"),
  profesionalId: z.coerce.number().int().positive("elige un profesional"),
  inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "fecha y hora inválidas"),
  duracion: z.coerce.number().int().min(10).max(240).optional(),
  salaId: z.coerce.number().int().positive().optional(),
  reprogramar: z.coerce.number().int().positive().optional(), // cita que se mueve a esta hora
  motivo: z.string().max(200).optional(),
  notas: z.string().max(1000).optional(),
  sobreturno: z.literal("on").optional(),
  urgencia: z.literal("1").optional(),
  servicioId: z.coerce.number().int().positive().optional(),
});

export async function crearTurno(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("agendar");
  const sede = await requerirSede(); // el turno se da en la sede donde está trabajando el usuario
  const parsed = TurnoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { sobreturno: sobre, urgencia, reprogramar, ...d } = parsed.data;
  if (urgencia) await requerir("urgencias");
  const sobreturno = sobre === "on";
  const inicio = desdeInputLocal(d.inicio);

  if (inicio.getTime() < Date.now() - 60 * 60_000) return { error: "No se pueden agendar turnos en el pasado." };

  if (reprogramar) {
    const [vieja] = await db.select({ sedeId: turnos.sedeId, pacienteId: turnos.pacienteId }).from(turnos).where(eq(turnos.id, reprogramar));
    if (!vieja || vieja.pacienteId !== d.pacienteId || !(await puedeOperarEnSede(vieja.sedeId))) return { error: "La cita que quieres mover no es de este paciente." };
  }
  // Horarios, bloqueos, cruces de profesional y sala, recordatorios y consentimiento: ver src/lib/reservas.ts.
  const r = await reservar({ ...d, inicio, sedeId: sede.id, sobreturno, urgencia: !!urgencia, origen: "recepcion", reprogramadoDe: reprogramar });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath("/agenda");
  revalidatePath("/");
  redirect(`/agenda?fecha=${hoyISO(inicio)}`);
}

/** Desde qué estado se puede pasar a cuál: evita, por ejemplo, revivir una cita ya reprogramada. */
const PASOS: Partial<Record<(typeof estadoTurno.enumValues)[number], (typeof estadoTurno.enumValues)[number][]>> = {
  confirmado: ["pendiente"],
  en_sala: ["pendiente", "confirmado", "ausente"],
  en_atencion: ["pendiente", "confirmado", "en_sala"],
  atendido: ["en_sala", "en_atencion", "confirmado", "pendiente"],
  ausente: ["pendiente", "confirmado"],
  cancelado: ["pendiente", "confirmado"],
};

export async function cambiarEstadoTurno(fd: FormData) {
  await requerir("operarAgenda");
  const id = Number(fd.get("id"));
  const estado = z.enum(estadoTurno.enumValues).parse(fd.get("estado"));
  const desde = PASOS[estado];
  const [t] = await db.select({ sedeId: turnos.sedeId }).from(turnos).where(eq(turnos.id, id));
  if (!t || !desde || !(await puedeOperarEnSede(t.sedeId))) return; // turno de una sede ajena o cambio sin sentido
  await db.update(turnos).set({ estado }).where(and(eq(turnos.id, id), inArray(turnos.estado, desde)));
  if (estado === "cancelado") await cancelarRecordatorios(id);
  revalidatePath("/agenda");
  revalidatePath("/");
}

/* ───────────── Consultas (historia clínica) ───────────── */

const num = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();

const ConsultaSchema = z.object({
  pacienteId: z.coerce.number().int().positive(),
  turnoId: optInt,
  motivo: z.string().min(3, "indica el motivo de consulta").max(200),
  anamnesis: z.string().max(5000).optional(),
  examenFisico: z.string().max(5000).optional(),
  diagnostico: z.string().max(200).optional(),
  codigoCie10: z.string().toUpperCase().regex(/^[A-Z]\d{2}(\.\d{1,2})?$/, "formato CIE-10 inválido (ej. I10 o J06.9)").optional(),
  tratamiento: z.string().max(5000).optional(),
  receta: z.string().max(5000).optional(),
  presionSistolica: num(50, 260),
  presionDiastolica: num(30, 160),
  frecuenciaCardiaca: num(20, 250),
  frecuenciaRespiratoria: num(4, 80),
  temperatura: num(30, 45),
  saturacion: num(50, 100),
  peso: num(1, 400),
  talla: num(30, 250),
  // Historia estructurada
  antecedentes: z.string().max(3000).optional(),
  revisionSistemas: z.string().max(3000).optional(),
  analisis: z.string().max(5000).optional(),
  diagnosticosRelacionados: z.string().max(1500).optional(),
  tipoDiagnostico: z.enum(TIPOS_DIAGNOSTICO.map((x) => x.v) as [string, ...string[]]).optional(),
  finalidad: z.enum(FINALIDADES.map((x) => x.v) as [string, ...string[]]).optional(),
  causaExterna: z.enum(CAUSAS_EXTERNAS.map((x) => x.v) as [string, ...string[]]).optional(),
  ordenes: z.string().max(3000).optional(),
  incapacidadDias: z.coerce.number().int().min(1).max(365).optional(),
  remision: z.string().max(2000).optional(),
  recomendaciones: z.string().max(3000).optional(),
  control: z.string().max(100).optional(),
  enfermedadActual: z.string().max(5000).optional(),
  evolucion: z.string().max(5000).optional(),
  acompanante: z.string().max(160).optional(),
  iaRevisada: z.literal("on").optional(),
  antecedentesPatologicos: z.string().max(2000).optional(),
  antecedentesAlergicos: z.string().max(2000).optional(),
  antecedentesQuirurgicos: z.string().max(2000).optional(),
  antecedentesVih: z.string().max(2000).optional(),
  antecedentesDiabetes: z.string().max(2000).optional(),
  antecedentesCancer: z.string().max(2000).optional(),
  antecedentesFarmacologicos: z.string().max(2000).optional(),
  tratamientosEsteticosPrevios: z.string().max(2000).optional(),
  tipoTratamientoPrevio: z.string().max(500).optional(),
  fechaTratamientoPrevio: z.string().max(100).optional(),
  resultadosTratamientoPrevio: z.string().max(2000).optional(),
  evaluacionGeneral: z.string().max(2000).optional(),
  analisisZona: z.string().max(2000).optional(),
  expectativas: z.string().max(2000).optional(),
});

const CAMPOS_SOLO_FORM = [
  "antecedentesPatologicos",
  "antecedentesAlergicos",
  "antecedentesQuirurgicos",
  "antecedentesVih",
  "antecedentesDiabetes",
  "antecedentesCancer",
  "antecedentesFarmacologicos",
  "tratamientosEsteticosPrevios",
  "tipoTratamientoPrevio",
  "fechaTratamientoPrevio",
  "resultadosTratamientoPrevio",
  "evaluacionGeneral",
  "analisisZona",
  "expectativas",
];

function normalizarConsulta(d: z.infer<typeof ConsultaSchema>) {
  const antecedentes = escribirAntecedentesHC({
    antecedentesPatologicos: d.antecedentesPatologicos ?? "",
    antecedentesAlergicos: d.antecedentesAlergicos ?? "",
    antecedentesQuirurgicos: d.antecedentesQuirurgicos ?? "",
    antecedentesVih: d.antecedentesVih ?? "",
    antecedentesDiabetes: d.antecedentesDiabetes ?? "",
    antecedentesCancer: d.antecedentesCancer ?? "",
    antecedentesFarmacologicos: d.antecedentesFarmacologicos ?? "",
    tratamientosEsteticosPrevios: d.tratamientosEsteticosPrevios ?? "",
    tipoTratamientoPrevio: d.tipoTratamientoPrevio ?? "",
    fechaTratamientoPrevio: d.fechaTratamientoPrevio ?? "",
    resultadosTratamientoPrevio: d.resultadosTratamientoPrevio ?? "",
    otros: d.antecedentes ?? "",
  });
  const examenFisico = escribirExamenFisico(d.evaluacionGeneral ?? "", d.analisisZona ?? "", d.examenFisico ?? "");
  const anamnesis = escribirAnamnesis(d.expectativas ?? "", d.anamnesis ?? "");
  if (antecedentes.length > 3000) return { ok: false as const, error: "Los antecedentes no pueden superar 3.000 caracteres en total." };
  if (examenFisico.length > 5000) return { ok: false as const, error: "El examen físico no puede superar 5.000 caracteres en total." };
  if (anamnesis.length > 5000) return { ok: false as const, error: "La anamnesis y las expectativas no pueden superar 5.000 caracteres en total." };
  /* eslint-disable @typescript-eslint/no-unused-vars -- se quitan las propiedades de formulario no persistidas */
  const {
    antecedentesPatologicos: _antecedentesPatologicos,
    antecedentesAlergicos: _antecedentesAlergicos,
    antecedentesQuirurgicos: _antecedentesQuirurgicos,
    antecedentesVih: _antecedentesVih,
    antecedentesDiabetes: _antecedentesDiabetes,
    antecedentesCancer: _antecedentesCancer,
    antecedentesFarmacologicos: _antecedentesFarmacologicos,
    tratamientosEsteticosPrevios: _tratamientosEsteticosPrevios,
    tipoTratamientoPrevio: _tipoTratamientoPrevio,
    fechaTratamientoPrevio: _fechaTratamientoPrevio,
    resultadosTratamientoPrevio: _resultadosTratamientoPrevio,
    evaluacionGeneral: _evaluacionGeneral,
    analisisZona: _analisisZona,
    expectativas: _expectativas,
    ...campos
  } = d;
  /* eslint-enable @typescript-eslint/no-unused-vars */
  return { ok: true as const, data: { ...campos, antecedentes, examenFisico, anamnesis } };
}

export async function crearConsulta(_: ActionState, fd: FormData): Promise<ActionState> {
  // Sólo un médico escribe en la historia clínica, y siempre queda firmada con SU nombre:
  // el autor sale de la sesión, nunca del formulario.
  const u = await requerir("consultar");
  if (!u.profesionalId) return { error: "Tu usuario no está vinculado a una ficha de profesional. Pídeselo al administrador." };

  const parsed = ConsultaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const normalizada = normalizarConsulta(parsed.data);
  if (!normalizada.ok) return { error: normalizada.error };
  const { temperatura, peso, iaRevisada, ...d } = normalizada.data;
  const [acceso, turno] = await Promise.all([
    accesoHC(u, d.pacienteId),
    d.turnoId ? db.select({ pacienteId: turnos.pacienteId }).from(turnos).where(eq(turnos.id, d.turnoId)) : Promise.resolve(null),
  ]);
  if (!acceso.ok) return { error: "No tienes acceso a la historia clínica de este paciente." };
  if (turno && turno[0]?.pacienteId !== d.pacienteId) return { error: "El turno no corresponde a este paciente." };

  // Autoría: sin registro profesional la firma no tiene validez, así que no se firma.
  const [pro] = await db.select({ registro: profesionales.registro }).from(profesionales).where(eq(profesionales.id, u.profesionalId));
  if (!pro?.registro) return { error: "Falta tu registro médico o tarjeta profesional en tu ficha. Sin él no se puede firmar la historia: pídele al administrador que lo agregue en Profesionales." };
  if (d.codigoCie10) {
    const [dx] = await db.select({ nombre: cie10.nombre }).from(cie10).where(eq(cie10.codigo, d.codigoCie10));
    if (dx && !d.diagnostico) d.diagnostico = dx.nombre.slice(0, 200);
  }

  // Regla clínica: lo que sugirió la IA sólo entra si el profesional declara que lo revisó. La base lo vuelve a comprobar al firmar.
  const deMios = and(eq(borradoresIa.pacienteId, d.pacienteId), eq(borradoresIa.usuarioId, u.id), eq(borradoresIa.estado, "sugerido"));
  const [sugerido] = await db.select({ id: borradoresIa.id }).from(borradoresIa).where(deMios).limit(1);
  if (sugerido && !iaRevisada) return { error: "Usaste un borrador de la IA. Revisa cada sección y marca «Revisé y corregí lo que sugirió la IA» antes de firmar." };

  let nueva: { id: number; huella: string | null };
  try {
    nueva = await db.transaction(async (tx) => {
      const revisados = sugerido ? await tx.update(borradoresIa).set({ estado: "revisado", revisadoEn: new Date() }).where(deMios).returning({ id: borradoresIa.id }) : [];
      const [c] = await tx
        .insert(consultas)
        .values({ ...d, profesionalId: u.profesionalId!, autorUsuarioId: u.id, iaAsistida: revisados.length > 0, temperatura: temperatura?.toString(), peso: peso?.toString() })
        .returning({ id: consultas.id, huella: consultas.huella });
      if (revisados.length) await tx.update(borradoresIa).set({ consultaId: c.id }).where(inArray(borradoresIa.id, revisados.map((x) => x.id)));
      return c;
    });
  } catch (e) {
    const t = `${(e as Error).message} ${((e as Error).cause as Error | undefined)?.message ?? ""}`;
    if (t.includes("IA_SIN_REVISAR")) return { error: "Hay un borrador de la IA sin revisar para este paciente. Revísalo antes de firmar." };
    throw e;
  }
  await Promise.all([
    auditar(u, "crear_consulta", { pacienteId: d.pacienteId, consultaId: nueva.id, detalle: `Firmada · folio ${nueva.id} · huella ${nueva.huella?.slice(0, 12)}${sugerido ? " · con borrador de IA revisado" : ""}` }),
    d.turnoId ? db.update(turnos).set({ estado: "atendido" }).where(eq(turnos.id, d.turnoId)) : null,
    // Los antecedentes viven en la ficha del paciente: lo que el médico actualiza hoy lo ve en la próxima consulta.
    d.antecedentes !== undefined ? db.update(pacientes).set({ antecedentes: d.antecedentes ?? null }).where(eq(pacientes.id, d.pacienteId)) : null,
  ]);

  // Cuidados posteriores del procedimiento, si el servicio los tiene y así está configurado.
  if (d.turnoId) {
    const turnoId = d.turnoId;
    after(() => enviarIndicaciones(turnoId, true).catch((e) => console.error("Indicaciones:", e instanceof ErrorServicio ? e.message : e)));
  }

  revalidatePath(`/pacientes/${d.pacienteId}`);
  revalidatePath("/historias");
  redirect(`/pacientes/${d.pacienteId}`);
}

/** Reescribe una consulta ya guardada. Sólo en historias de prueba: la base rechaza el cambio en cualquier otra. */
export async function editarConsultaPrueba(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("consultar");
  const id = z.coerce.number().int().positive().parse(fd.get("consultaId"));
  const parsed = ConsultaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const normalizada = normalizarConsulta(parsed.data);
  if (!normalizada.ok) return { error: normalizada.error };
  const d = normalizada.data;
  const [c] = await db.select({ pacienteId: consultas.pacienteId }).from(consultas).where(eq(consultas.id, id));
  if (!c || c.pacienteId !== d.pacienteId || !(await esDePrueba(c.pacienteId))) return { error: "Sólo se pueden editar las consultas de una historia de prueba." };
  // Lo que se dejó vacío queda vacío.
  const vacios = Object.fromEntries(Object.keys(ConsultaSchema.shape).filter((k) => !["pacienteId", "turnoId", "motivo", "iaRevisada", ...CAMPOS_SOLO_FORM].includes(k)).map((k) => [k, null]));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- no se guardan
  const { pacienteId, turnoId, iaRevisada, temperatura, peso, ...valores } = d;
  await db.update(consultas).set({ ...vacios, ...valores, temperatura: temperatura?.toString() ?? null, peso: peso?.toString() ?? null }).where(eq(consultas.id, id));
  await auditar(u, "configuracion", { pacienteId, consultaId: id, detalle: "Editó una consulta de la historia de prueba" });
  revalidatePath(`/pacientes/${pacienteId}`);
  redirect(`/pacientes/${pacienteId}#consulta-${id}`);
}

/* ───────────── Caja ───────────── */

const PagoSchema = z.object({
  pacienteId: z.coerce.number().int().positive("elige un paciente"),
  turnoId: optInt,
  concepto: z.string().min(3).max(160),
  monto: z.coerce.number().positive("el monto debe ser mayor a 0").max(100_000_000),
  metodo: z.enum(["efectivo", "tarjeta", "transferencia", "seguro"]),
  estado: z.enum(["pagado", "pendiente"]).default("pagado"),
});

export async function crearPago(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("caja");
  const sede = await requerirSede(); // el cobro entra a la caja de la sede actual
  const parsed = PagoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  // El dinero que entra hoy queda asociado a la caja abierta; el efectivo exige caja abierta.
  const abierta = await getCajaAbierta(sede.id);
  const entra = d.estado === "pagado" && d.metodo !== "seguro";
  if (entra && d.metodo === "efectivo" && !abierta) return { error: "Para recibir efectivo, primero abre la caja." };
  await db.insert(pagos).values({ ...d, monto: d.monto.toFixed(2), sedeId: sede.id, cajaId: entra ? (abierta?.c.id ?? null) : null });
  revalidatePath("/caja");
  redirect("/caja");
}

export async function marcarPagado(fd: FormData) {
  await requerir("caja");
  const id = Number(fd.get("id"));
  const [p] = await db.select({ sedeId: pagos.sedeId, metodo: pagos.metodo }).from(pagos).where(eq(pagos.id, id));
  if (!p || !(await puedeOperarEnSede(p.sedeId))) return;
  // Lo que debe una aseguradora se cobra con su factura (Paso 8), no uno por uno.
  if (p.metodo === "seguro") return;
  const abierta = await getCajaAbierta(p.sedeId);
  if (p.metodo === "efectivo" && !abierta) return;
  // La fecha pasa a ser la de hoy: el dinero entra hoy, no el día en que quedó debiendo.
  await db.update(pagos).set({ estado: "pagado", cajaId: abierta?.c.id ?? null, fecha: new Date() }).where(and(eq(pagos.id, id), eq(pagos.estado, "pendiente")));
  revalidatePath("/caja");
  revalidatePath("/deudas");
}

const CobroDeudaSchema = z.object({
  id: z.coerce.number().int().positive(),
  monto: z.coerce.number("escribe cuánto paga").positive("escribe cuánto paga"),
  metodo: z.enum(["efectivo", "tarjeta", "transferencia", "saldo"], "elige cómo paga"),
});

/** Recibe el total o un abono de un cobro pendiente. Con abono, lo que falta sigue pendiente con su fecha original. */
export async function cobrarDeuda(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const parsed = CobroDeudaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, metodo } = parsed.data;
  const monto = Math.round(parsed.data.monto * 100) / 100;
  const [previo] = await db.select({ sedeId: pagos.sedeId }).from(pagos).where(eq(pagos.id, id));
  if (!previo || !(await puedeOperarEnSede(previo.sedeId))) return { error: "No encontramos ese cobro en tu sede." };
  const abierta = await getCajaAbierta(previo.sedeId);
  if (metodo === "efectivo" && !abierta) return { error: "Para recibir efectivo, primero abre la caja." };
  const error = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(pagos).where(eq(pagos.id, id)).for("update"); // dos personas no cobran lo mismo a la vez
    if (p.estado !== "pendiente") return "Este cobro ya se había registrado.";
    if (p.metodo === "seguro") return "Lo que debe la aseguradora se cobra en Facturación EPS.";
    const debe = Number(p.monto);
    if (monto > debe) return "El pago es mayor que la deuda.";
    if (metodo === "saldo") {
      const sinSaldo = await gastarSaldo(tx, { pacienteId: p.pacienteId, monto, concepto: p.concepto, pagoId: p.id, usuarioId: u.id });
      if (sinSaldo) return sinSaldo;
    }
    const entra = { metodo, estado: "pagado" as const, cajaId: metodo === "saldo" ? null : (abierta?.c.id ?? null), fecha: new Date() };
    if (monto === debe) await tx.update(pagos).set(entra).where(eq(pagos.id, id));
    else {
      await tx.update(pagos).set({ monto: (debe - monto).toFixed(2) }).where(eq(pagos.id, id));
      await tx.insert(pagos).values({ pacienteId: p.pacienteId, turnoId: p.turnoId, sedeId: p.sedeId, concepto: `Abono: ${p.concepto}`.slice(0, 160), monto: monto.toFixed(2), ...entra });
    }
    return null;
  });
  revalidatePath("/deudas");
  revalidatePath("/caja");
  revalidatePath("/pacientes/[id]", "layout");
  return { error };
}

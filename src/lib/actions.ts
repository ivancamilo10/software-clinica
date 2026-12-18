"use server";

/**
 * Server Actions: todas las escrituras a la base pasan por aquí.
 * Cada acción empieza con `requerir(permiso)`: verifica sesión y rol en el servidor.
 * (Las Server Actions son endpoints POST públicos: ocultar un botón NO es seguridad.)
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { desdeInputLocal, hoyISO } from "./fechas";
import { formToObject, idsDe, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { puedeOperarEnSede, requerirSede } from "./sede";
import { validarTurno } from "./disponibilidad";
import { getCajaAbierta } from "./caja";
import { accesoHC, auditar, ipActual } from "./hc";
import { CAUSAS_EXTERNAS, FINALIDADES, TIPOS_DIAGNOSTICO } from "./hc-plantilla";
import { cancelarRecordatorios, normalizarCelular, procesarPendientes, programarRecordatorios, VERSION_CONSENTIMIENTO } from "./recordatorios";
import { randomBytes } from "node:crypto";

const { pacientes, profesionales, turnos, consultas, pagos, estadoTurno, profesionalSedes, especialidades, servicios } = schema;

const optStr = z.string().max(500).optional();
const optInt = z.coerce.number().int().optional();

/* ───────────── Pacientes ───────────── */

const PacienteSchema = z.object({
  id: optInt,
  nombres: z.string().min(2, "mínimo 2 letras").max(80),
  apellidos: z.string().min(2, "mínimo 2 letras").max(80),
  tipoDocumento: z.enum(["CC", "TI", "CE", "PA", "RC"]).default("CC"),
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
  autoriza: z.literal("on").optional(),
});

export async function guardarPaciente(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("editarPaciente");
  const parsed = PacienteSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { id, autoriza, ...data } = parsed.data;
  const canal = data.canalRecordatorio ?? null;
  if (canal === "email" && !data.email) return { error: "Para recordatorios por correo falta el correo del paciente." };
  if (canal === "whatsapp" && !normalizarCelular(data.telefono ?? null)) return { error: "Para WhatsApp hace falta un celular colombiano válido (10 dígitos, empieza por 3)." };
  const [antes] = id ? await db.select({ canal: pacientes.canalRecordatorio }).from(pacientes).where(eq(pacientes.id, id)) : [];
  const cambiaCanal = (antes?.canal ?? null) !== canal;
  if (cambiaCanal && canal && !autoriza) return { error: "Marca que el paciente autorizó recibir recordatorios (queda registrado)." };

  const [dup] = await db
    .select({ id: pacientes.id })
    .from(pacientes)
    .where(and(eq(pacientes.documento, data.documento), id ? ne(pacientes.id, id) : undefined));
  if (dup) return { error: "Ya existe un paciente con ese número de documento." };

  const vacios = { fechaNacimiento: null, sexo: null, telefono: null, email: null, direccion: null, planId: null, numeroAfiliado: null, grupoSanguineo: null, alergias: null, antecedentes: null, canalRecordatorio: null };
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
  registro: optStr,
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
  duracion: z.coerce.number().int().min(10).max(240).default(30),
  motivo: z.string().max(200).optional(),
  notas: z.string().max(1000).optional(),
  sobreturno: z.literal("on").optional(),
  servicioId: z.coerce.number().int().positive().optional(),
});

export async function crearTurno(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("agendar");
  const sede = await requerirSede(); // el turno se da en la sede donde está trabajando el usuario
  const parsed = TurnoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { sobreturno: sobre, ...d } = parsed.data;
  const sobreturno = sobre === "on";
  const inicio = desdeInputLocal(d.inicio);

  if (inicio.getTime() < Date.now() - 60 * 60_000) return { error: "No se pueden agendar turnos en el pasado." };

  const [atiende] = await db
    .select({ id: profesionalSedes.profesionalId })
    .from(profesionalSedes)
    .where(and(eq(profesionalSedes.profesionalId, d.profesionalId), eq(profesionalSedes.sedeId, sede.id)));
  if (!atiende) return { error: `Ese profesional no atiende en ${sede.nombre}.` };
  if (d.servicioId) {
    const [s] = await db.select({ id: servicios.id }).from(servicios).where(and(eq(servicios.id, d.servicioId), eq(servicios.activo, true)));
    if (!s) return { error: "Servicio no disponible." };
  }

  // Horarios, bloqueos, superposición y cupo de sobreturnos (ver src/lib/disponibilidad.ts).
  const error = await validarTurno({ profesionalId: d.profesionalId, sedeId: sede.id, inicio, duracion: d.duracion, sobreturno });
  if (error) return { error };

  const [nuevo] = await db
    .insert(turnos)
    .values({ ...d, inicio, sedeId: sede.id, sobreturno, codigo: randomBytes(16).toString("hex") })
    .returning({ id: turnos.id });
  // Paso 9: confirmación inmediata y recordatorio 24 h antes, si el paciente lo autorizó.
  if (await programarRecordatorios(nuevo.id)) await procesarPendientes({ turnoId: nuevo.id }).catch(() => undefined);
  revalidatePath("/agenda");
  revalidatePath("/");
  redirect(`/agenda?fecha=${hoyISO(inicio)}`);
}

export async function cambiarEstadoTurno(fd: FormData) {
  await requerir("agenda");
  const id = Number(fd.get("id"));
  const estado = z.enum(estadoTurno.enumValues).parse(fd.get("estado"));
  const [t] = await db.select({ sedeId: turnos.sedeId }).from(turnos).where(eq(turnos.id, id));
  if (!t || !(await puedeOperarEnSede(t.sedeId))) return; // turno de una sede ajena
  await db.update(turnos).set({ estado }).where(eq(turnos.id, id));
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
});

export async function crearConsulta(_: ActionState, fd: FormData): Promise<ActionState> {
  // Sólo un médico escribe en la historia clínica, y siempre queda firmada con SU nombre:
  // el autor sale de la sesión, nunca del formulario.
  const u = await requerir("consultar");
  if (!u.profesionalId) return { error: "Tu usuario no está vinculado a una ficha de profesional. Pídeselo al administrador." };

  const parsed = ConsultaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { temperatura, peso, ...d } = parsed.data;
  const [acceso, turno] = await Promise.all([
    accesoHC(u, d.pacienteId),
    d.turnoId ? db.select({ pacienteId: turnos.pacienteId }).from(turnos).where(eq(turnos.id, d.turnoId)) : Promise.resolve(null),
  ]);
  if (!acceso.ok) return { error: "No tienes acceso a la historia clínica de este paciente." };
  if (turno && turno[0]?.pacienteId !== d.pacienteId) return { error: "El turno no corresponde a este paciente." };

  const [nueva] = await db
    .insert(consultas)
    .values({
      ...d,
      profesionalId: u.profesionalId,
      temperatura: temperatura?.toString(),
      peso: peso?.toString(),
    })
    .returning({ id: consultas.id, huella: consultas.huella });
  await Promise.all([
    auditar(u, "crear_consulta", { pacienteId: d.pacienteId, consultaId: nueva.id, detalle: `Firmada · huella ${nueva.huella?.slice(0, 12)}` }),
    d.turnoId ? db.update(turnos).set({ estado: "atendido" }).where(eq(turnos.id, d.turnoId)) : null,
    // Los antecedentes viven en la ficha del paciente: lo que el médico actualiza hoy lo ve en la próxima consulta.
    d.antecedentes !== undefined ? db.update(pacientes).set({ antecedentes: d.antecedentes }).where(eq(pacientes.id, d.pacienteId)) : null,
  ]);

  revalidatePath(`/pacientes/${d.pacienteId}`);
  revalidatePath("/historias");
  redirect(`/pacientes/${d.pacienteId}`);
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
  await db.update(pagos).set({ estado: "pagado", cajaId: abierta?.c.id ?? null }).where(eq(pagos.id, id));
  revalidatePath("/caja");
}

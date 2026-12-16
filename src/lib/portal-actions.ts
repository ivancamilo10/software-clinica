"use server";

/**
 * Portal público de reservas (Paso 9). Estas acciones NO exigen sesión, así que todo se valida
 * en el servidor: datos, consentimiento, disponibilidad real, límites por paciente y por IP.
 */
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { desdeInputLocal, sumarDias, hoyISO } from "./fechas";
import { validarTurno } from "./disponibilidad";
import { servicioPorDefecto } from "./tarifas";
import { ipActual } from "./hc";
import { cancelarRecordatorios, normalizarCelular, procesarPendientes, programarRecordatorios, VERSION_CONSENTIMIENTO } from "./recordatorios";
import { DIAS_PORTAL, getTurnoPorCodigo, HORAS_MINIMAS } from "./portal";

const { consentimientos, pacientes, profesionales, profesionalSedes, turnos } = schema;

const ReservaSchema = z.object({
  sedeId: z.coerce.number().int().positive(),
  profesionalId: z.coerce.number().int().positive(),
  inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "elige un horario"),
  tipoDocumento: z.enum(["CC", "TI", "CE", "PA", "RC"]),
  documento: z.string().trim().regex(/^[A-Za-z0-9-]{4,30}$/, "documento inválido"),
  fechaNacimiento: z.iso.date("escribe tu fecha de nacimiento"),
  nombres: z.string().trim().min(2, "escribe tus nombres").max(80),
  apellidos: z.string().trim().min(2, "escribe tus apellidos").max(80),
  telefono: z.string().trim().min(7, "escribe un teléfono de contacto").max(30),
  email: z.email("correo inválido").optional(),
  canal: z.enum(["whatsapp", "email"]).optional(),
  aceptaDatos: z.literal("on", "debes autorizar el tratamiento de tus datos para reservar"),
  aceptaRecordatorios: z.literal("on").optional(),
  web: z.string().max(0).optional(), // trampa para bots: un humano no ve este campo
});

const ERROR_DATOS = "Los datos no coinciden con nuestro registro. Revisa tu documento y fecha de nacimiento, o llámanos para reservar.";

export async function reservarOnline(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = ReservaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const ip = await ipActual();

  // Máximo 5 reservas por hora desde la misma conexión (frena abusos y bots).
  const [{ n: recientes }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(consentimientos)
    .where(and(eq(consentimientos.ip, ip), eq(consentimientos.canal, "portal"), eq(consentimientos.tipo, "tratamiento_datos"), gt(consentimientos.fecha, new Date(Date.now() - 3_600_000))));
  if (recientes >= 5) return { error: "Demasiadas reservas desde esta conexión. Intenta más tarde o llámanos." };

  const inicio = desdeInputLocal(d.inicio);
  if (inicio.getTime() < Date.now() + HORAS_MINIMAS * 3_600_000) return { error: `Por internet se reserva con al menos ${HORAS_MINIMAS} horas de anticipación.` };
  if (hoyISO(inicio) > sumarDias(hoyISO(), DIAS_PORTAL)) return { error: `Por internet se reserva hasta ${DIAS_PORTAL} días adelante.` };

  const [pro] = await db
    .select({ duracion: profesionales.duracionTurno, especialidadId: profesionales.especialidadId })
    .from(profesionalSedes)
    .innerJoin(profesionales, eq(profesionalSedes.profesionalId, profesionales.id))
    .where(and(eq(profesionalSedes.sedeId, d.sedeId), eq(profesionalSedes.profesionalId, d.profesionalId), eq(profesionales.activo, true)));
  if (!pro) return { error: "Ese profesional no atiende en esa sede." };

  const canal = d.aceptaRecordatorios ? (d.canal ?? null) : null;
  if (canal === "whatsapp" && !normalizarCelular(d.telefono ?? null)) return { error: "Para WhatsApp escribe un celular válido (10 dígitos, empieza por 3)." };
  if (canal === "email" && !d.email) return { error: "Para recibir recordatorios por correo escribe tu correo." };

  // ¿Paciente conocido? Debe coincidir la fecha de nacimiento: así nadie reserva a nombre de otro.
  const [existente] = await db.select().from(pacientes).where(eq(pacientes.documento, d.documento));
  let pacienteId = existente?.id ?? 0;
  if (existente) {
    if (existente.tipoDocumento !== d.tipoDocumento || existente.fechaNacimiento !== d.fechaNacimiento) return { error: ERROR_DATOS };
    pacienteId = existente.id;
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(turnos)
      .where(and(eq(turnos.pacienteId, pacienteId), eq(turnos.origen, "portal"), inArray(turnos.estado, ["pendiente", "confirmado"]), gte(turnos.inicio, new Date())));
    if (n >= 2) return { error: "Ya tienes 2 citas reservadas por internet. Para más, llámanos." };
  }

  const error = await validarTurno({ profesionalId: d.profesionalId, sedeId: d.sedeId, inicio, duracion: pro.duracion, sobreturno: false });
  if (error) return { error: error.includes("ya tiene un turno") ? "Ese horario se acaba de ocupar. Elige otro." : error };

  if (!existente) {
    const [nuevo] = await db
      .insert(pacientes)
      .values({
        tipoDocumento: d.tipoDocumento,
        documento: d.documento,
        fechaNacimiento: d.fechaNacimiento,
        nombres: d.nombres,
        apellidos: d.apellidos,
        telefono: d.telefono,
        email: d.email ?? null,
      })
      .returning({ id: pacientes.id });
    pacienteId = nuevo.id;
  } else {
    // De un paciente conocido sólo se completan datos de contacto vacíos; nunca se sobrescriben desde internet.
    await db
      .update(pacientes)
      .set({ telefono: existente.telefono ?? d.telefono ?? null, email: existente.email ?? d.email ?? null })
      .where(eq(pacientes.id, existente.id));
  }

  await db.insert(consentimientos).values([
    { pacienteId, tipo: "tratamiento_datos", version: VERSION_CONSENTIMIENTO, aceptado: true, canal: "portal", ip },
    ...(canal ? [{ pacienteId, tipo: "recordatorios", version: VERSION_CONSENTIMIENTO, aceptado: true, canal: "portal", ip }] : []),
  ]);
  if (canal) await db.update(pacientes).set({ canalRecordatorio: canal }).where(eq(pacientes.id, pacienteId));

  const codigo = randomBytes(16).toString("hex");
  const [t] = await db
    .insert(turnos)
    .values({
      pacienteId,
      profesionalId: d.profesionalId,
      sedeId: d.sedeId,
      inicio,
      duracion: pro.duracion,
      motivo: "Reserva por internet",
      servicioId: (await servicioPorDefecto(pro.especialidadId)) ?? null,
      origen: "portal",
      codigo,
    })
    .returning({ id: turnos.id });

  if (await programarRecordatorios(t.id)) await procesarPendientes({ turnoId: t.id }).catch(() => undefined);
  revalidatePath("/agenda");
  redirect(`/reservar/turno/${codigo}?nuevo=1`);
}

async function turnoGestionable(codigo: string) {
  const t = await getTurnoPorCodigo(codigo);
  if (!t || !["pendiente", "confirmado"].includes(t.t.estado)) return null;
  return t;
}

export async function cancelarReserva(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await turnoGestionable(String(fd.get("codigo") ?? ""));
  if (!t) return { error: "Esta cita ya no se puede cancelar." };
  if (t.t.inicio.getTime() < Date.now() + HORAS_MINIMAS * 3_600_000) return { error: `Faltan menos de ${HORAS_MINIMAS} horas: para cancelar llámanos.` };
  await db.update(turnos).set({ estado: "cancelado", notas: sql`coalesce(${turnos.notas} || E'\n', '') || 'Cancelada por el paciente por internet.'` }).where(eq(turnos.id, t.t.id));
  await cancelarRecordatorios(t.t.id);
  revalidatePath("/agenda");
  revalidatePath(`/reservar/turno/${t.t.codigo}`);
  return { error: null };
}

export async function confirmarReserva(_: ActionState, fd: FormData): Promise<ActionState> {
  const t = await turnoGestionable(String(fd.get("codigo") ?? ""));
  if (!t || t.t.estado !== "pendiente") return { error: "Esta cita ya no se puede confirmar." };
  await db.update(turnos).set({ estado: "confirmado" }).where(eq(turnos.id, t.t.id));
  revalidatePath("/agenda");
  revalidatePath(`/reservar/turno/${t.t.codigo}`);
  return { error: null };
}

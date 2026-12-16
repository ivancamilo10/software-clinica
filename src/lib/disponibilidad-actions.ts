"use server";

/** Configuración de la disponibilidad: horarios de atención y bloqueos (feriados, cierres, licencias). */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requerir } from "./auth";
import { requerirSede, puedeOperarEnSede } from "./sede";
import { formToObject, primerError, type ActionState } from "./action-state";
import { aMinutos, DIAS, rangoDia } from "./fechas";
import { festivosColombia } from "./festivos";

const { horarios, bloqueos, profesionalSedes, turnos } = schema;
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "hora inválida (HH:MM)");

/* ───────────── Horarios ───────────── */

export async function agregarHorario(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("disponibilidad");
  const sede = await requerirSede();
  const parsed = z.object({ profesionalId: z.coerce.number().int().positive(), desde: hhmm, hasta: hhmm }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const { profesionalId, desde, hasta } = parsed.data;
  const dias = [...new Set(fd.getAll("dias").map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);

  if (!dias.length) return { error: "Elige al menos un día." };
  if (aMinutos(hasta) - aMinutos(desde) < 15) return { error: "El bloque debe durar al menos 15 minutos y terminar después de empezar." };

  const [atiende] = await db
    .select({ id: profesionalSedes.profesionalId })
    .from(profesionalSedes)
    .where(and(eq(profesionalSedes.profesionalId, profesionalId), eq(profesionalSedes.sedeId, sede.id)));
  if (!atiende) return { error: `Ese profesional no está asignado a ${sede.nombre}.` };

  // Un bloque no puede pisar otro del mismo profesional el mismo día, en NINGUNA sede.
  const existentes = await db
    .select({ dia: horarios.diaSemana, desde: horarios.horaInicio, hasta: horarios.horaFin })
    .from(horarios)
    .where(and(eq(horarios.profesionalId, profesionalId), inArray(horarios.diaSemana, dias)));
  const choque = existentes.find((h) => aMinutos(h.desde) < aMinutos(hasta) && aMinutos(desde) < aMinutos(h.hasta));
  if (choque) return { error: `Se cruza con su horario del ${DIAS[choque.dia].toLowerCase()} de ${choque.desde} a ${choque.hasta} (puede ser en otra sede).` };

  await db.insert(horarios).values(dias.map((diaSemana) => ({ profesionalId, sedeId: sede.id, diaSemana, horaInicio: desde, horaFin: hasta })));
  revalidatePath("/disponibilidad");
  redirect("/disponibilidad?ok=horario");
}

export async function eliminarHorario(fd: FormData) {
  await requerir("disponibilidad");
  const id = Number(fd.get("id"));
  const [h] = await db.select({ sedeId: horarios.sedeId }).from(horarios).where(eq(horarios.id, id));
  if (!h || !(await puedeOperarEnSede(h.sedeId))) return;
  // Los turnos ya dados NO se borran: quedan en la agenda para reprogramarlos a mano.
  await db.delete(horarios).where(eq(horarios.id, id));
  revalidatePath("/disponibilidad");
}

/* ───────────── Bloqueos ───────────── */

const BloqueoSchema = z
  .object({
    tipo: z.enum(["feriado", "cierre_sede", "licencia"]),
    desde: z.iso.date(),
    hasta: z.iso.date(),
    motivo: z.string().min(3, "indica el motivo").max(160),
    profesionalId: z.coerce.number().int().positive().optional(),
  })
  .refine((b) => b.hasta >= b.desde, { message: "la fecha final no puede ser anterior a la inicial", path: ["hasta"] })
  .refine((b) => b.tipo !== "licencia" || b.profesionalId, { message: "elige el profesional de la licencia", path: ["profesionalId"] });

export async function crearBloqueo(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("disponibilidad");
  const sede = await requerirSede();
  const parsed = BloqueoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const b = parsed.data;

  await db.insert(bloqueos).values({
    ...b,
    sedeId: b.tipo === "cierre_sede" ? sede.id : null,
    profesionalId: b.tipo === "licencia" ? b.profesionalId : null,
  });

  // Turnos ya dados que caen en el bloqueo: no se cancelan solos, se avisa para reprogramarlos.
  const { inicio } = rangoDia(b.desde);
  const { fin } = rangoDia(b.hasta);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(turnos)
    .where(
      and(
        gte(turnos.inicio, inicio),
        lt(turnos.inicio, fin),
        or(eq(turnos.estado, "pendiente"), eq(turnos.estado, "confirmado")),
        b.tipo === "cierre_sede" ? eq(turnos.sedeId, sede.id) : undefined,
        b.tipo === "licencia" ? eq(turnos.profesionalId, b.profesionalId!) : undefined,
      ),
    );
  revalidatePath("/disponibilidad");
  redirect(`/disponibilidad?ok=bloqueo&afectados=${n}`);
}

export async function eliminarBloqueo(fd: FormData) {
  await requerir("disponibilidad");
  const id = Number(fd.get("id"));
  const [b] = await db.select({ sedeId: bloqueos.sedeId }).from(bloqueos).where(eq(bloqueos.id, id));
  if (!b || (b.sedeId && !(await puedeOperarEnSede(b.sedeId)))) return;
  await db.delete(bloqueos).where(eq(bloqueos.id, id));
  revalidatePath("/disponibilidad");
}

/** Carga los festivos de Colombia de un año (omite los que ya estén). */
export async function cargarFestivos(fd: FormData) {
  await requerir("disponibilidad");
  const anio = Number(fd.get("anio"));
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) return;
  const lista = festivosColombia(anio);
  const ya = await db
    .select({ desde: bloqueos.desde })
    .from(bloqueos)
    .where(and(eq(bloqueos.tipo, "feriado"), inArray(bloqueos.desde, lista.map((f) => f.fecha))));
  const nuevos = lista.filter((f) => !ya.some((y) => y.desde === f.fecha));
  if (nuevos.length) {
    await db.insert(bloqueos).values(nuevos.map((f) => ({ tipo: "feriado" as const, desde: f.fecha, hasta: f.fecha, motivo: `Festivo: ${f.nombre}` })));
  }
  revalidatePath("/disponibilidad");
  redirect(`/disponibilidad?ok=festivos&n=${nuevos.length}`);
}

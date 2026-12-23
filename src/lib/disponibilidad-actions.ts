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
import { aMinutos, diaSemana, fmtFechaHora, horaHHMM, hoyISO, rangoDia } from "./fechas";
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

  // El horario nuevo manda: reemplaza lo que se cruce (de cualquier sede), salvo que deje citas sin horario.
  const actuales = await db.select().from(horarios).where(eq(horarios.profesionalId, profesionalId));
  const cruzados = actuales.filter((h) => dias.includes(h.diaSemana) && aMinutos(h.horaInicio) < aMinutos(hasta) && aMinutos(desde) < aMinutos(h.horaFin));
  const nuevos = dias.map((diaSemana) => ({ profesionalId, sedeId: sede.id, diaSemana, horaInicio: desde, horaFin: hasta }));
  const citas = await citasSinHorario(profesionalId, actuales, [...actuales.filter((h) => !cruzados.includes(h)), ...nuevos]);
  if (citas.length) return { error: mensajeCitas(citas) };

  await db.transaction(async (tx) => {
    if (cruzados.length) await tx.delete(horarios).where(inArray(horarios.id, cruzados.map((h) => h.id)));
    await tx.insert(horarios).values(nuevos);
  });
  revalidatePath("/disponibilidad");
  redirect(`/disponibilidad?ok=horario&reemplazados=${cruzados.length}`);
}

export async function eliminarHorario(fd: FormData) {
  await requerir("disponibilidad");
  const id = Number(fd.get("id"));
  const [h] = await db.select().from(horarios).where(eq(horarios.id, id));
  if (!h || !(await puedeOperarEnSede(h.sedeId))) return;
  const actuales = await db.select().from(horarios).where(eq(horarios.profesionalId, h.profesionalId));
  const citas = await citasSinHorario(h.profesionalId, actuales, actuales.filter((x) => x.id !== id));
  if (citas.length) redirect(`/disponibilidad?citas=${encodeURIComponent(mensajeCitas(citas))}`);
  await db.delete(horarios).where(eq(horarios.id, id));
  revalidatePath("/disponibilidad");
  redirect("/disponibilidad?ok=quitado");
}

type Franja = { sedeId: number; diaSemana: number; horaInicio: string; horaFin: string };

/** Citas futuras que hoy caen dentro del horario y con el cambio quedarían por fuera. */
async function citasSinHorario(profesionalId: number, antes: Franja[], despues: Franja[]) {
  const futuras = await db
    .select({ inicio: turnos.inicio, duracion: turnos.duracion, sedeId: turnos.sedeId })
    .from(turnos)
    .where(and(eq(turnos.profesionalId, profesionalId), gte(turnos.inicio, new Date()), inArray(turnos.estado, ["pendiente", "confirmado", "en_sala"])))
    .orderBy(turnos.inicio);
  return futuras.filter((t) => {
    const dia = diaSemana(hoyISO(t.inicio));
    const desde = aMinutos(horaHHMM(t.inicio));
    const cubre = (f: Franja) => f.sedeId === t.sedeId && f.diaSemana === dia && aMinutos(f.horaInicio) <= desde && desde + t.duracion <= aMinutos(f.horaFin);
    return antes.some(cubre) && !despues.some(cubre);
  });
}

const mensajeCitas = (citas: { inicio: Date }[]) =>
  `No se puede: hay ${citas.length} cita(s) agendada(s) en ese horario (${citas.slice(0, 3).map((c) => fmtFechaHora(c.inicio)).join("; ")}${citas.length > 3 ? "…" : ""}). Reprográmalas o cancélalas en la agenda primero.`;
/* ───────────── Bloqueos ───────────── */

const BloqueoSchema = z
  .object({
    tipo: z.enum(["feriado", "cierre_sede", "licencia", "sala"]),
    desde: z.iso.date(),
    hasta: z.iso.date(),
    motivo: z.string().min(3, "indica el motivo").max(160),
    profesionalId: z.coerce.number().int().positive().optional(),
    salaId: z.coerce.number().int().positive().optional(),
    horaDesde: z.string().regex(/^\d{2}:\d{2}$/, "hora inválida").optional(),
    horaHasta: z.string().regex(/^\d{2}:\d{2}$/, "hora inválida").optional(),
  })
  .refine((b) => !b.horaDesde === !b.horaHasta, { message: "escribe la hora de inicio y la de fin, o deja las dos vacías para todo el día", path: ["horaHasta"] })
  .refine((b) => !b.horaDesde || b.horaHasta! > b.horaDesde, { message: "la hora final debe ser posterior a la inicial", path: ["horaHasta"] })
  .refine((b) => b.tipo !== "sala" || b.salaId, { message: "elige la sala", path: ["salaId"] })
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
    sedeId: b.tipo === "cierre_sede" || b.tipo === "sala" ? sede.id : null,
    salaId: b.tipo === "sala" ? b.salaId : null,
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
        b.tipo === "sala" ? eq(turnos.salaId, b.salaId!) : undefined,
        b.horaDesde ? sql`to_char(${turnos.inicio} at time zone 'America/Bogota', 'HH24:MI') < ${b.horaHasta!} and to_char((${turnos.inicio} + ${turnos.duracion} * interval '1 minute') at time zone 'America/Bogota', 'HH24:MI') > ${b.horaDesde}` : undefined,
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

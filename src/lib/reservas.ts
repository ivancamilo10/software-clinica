import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getDisponibilidad, validarTurno } from "./disponibilidad";
import { desdeInputLocal, hoyISO, sumarDias } from "./fechas";
import { cancelarRecordatorios, procesarPendientes, programarRecordatorios } from "./recordatorios";
import { salasCompatibles, salasLibres } from "./salas";
import { motivoUrgencia } from "./urgencias";

const { turnos, servicios, profesionales, profesionalSedes, sedes } = schema;

type Reserva = {
  pacienteId: number;
  profesionalId: number;
  sedeId: number;
  inicio: Date;
  servicioId?: number | null;
  salaId?: number | null; // sin indicar: se asigna una compatible y libre
  duracion?: number;
  sobreturno?: boolean;
  /** Por urgencia se atiende cualquier día y a cualquier hora. Quien llama comprueba el permiso «urgencias»; nunca desde WhatsApp ni el portal. */
  urgencia?: boolean;
  motivo?: string | null;
  notas?: string | null;
  origen: "recepcion" | "portal" | "whatsapp";
  reprogramadoDe?: number;
};

const textoError = (e: unknown) => {
  const x = e as { message?: string; cause?: { message?: string } };
  return `${x?.message ?? ""} ${x?.cause?.message ?? ""}`;
};

/**
 * Única puerta para crear citas (panel, portal y WhatsApp). Comprueba horario, bloqueos y cruces; asigna sala; y si otra
 * persona reserva el mismo hueco en ese instante, la base rechaza la segunda y aquí se explica.
 */
export async function reservar(r: Reserva): Promise<{ id: number; codigo: string; error?: undefined } | { error: string }> {
  const [[atiende], [servicio]] = await Promise.all([
    db
      .select({ duracion: profesionales.duracionTurno })
      .from(profesionalSedes)
      .innerJoin(profesionales, eq(profesionalSedes.profesionalId, profesionales.id))
      .where(and(eq(profesionalSedes.profesionalId, r.profesionalId), eq(profesionalSedes.sedeId, r.sedeId), eq(profesionales.activo, true))),
    r.servicioId ? db.select().from(servicios).where(and(eq(servicios.id, r.servicioId), eq(servicios.activo, true))) : [],
  ]);
  if (!atiende) return { error: "Ese profesional no atiende en esa sede." };
  if (r.servicioId && !servicio) return { error: "Servicio no disponible." };
  const duracion = r.duracion ?? servicio?.duracion ?? atiende.duracion;
  const urgencia = !!r.urgencia && r.origen === "recepcion";
  const sobreturno = urgencia || (r.sobreturno ?? false);

  const error = urgencia ? null : await validarTurno({ profesionalId: r.profesionalId, sedeId: r.sedeId, inicio: r.inicio, duracion, sobreturno, excepto: r.reprogramadoDe });
  if (error) return { error };

  const compatibles = await salasCompatibles(r.sedeId, r.servicioId);
  let salaId = r.salaId ?? null;
  if (salaId && !compatibles.some((s) => s.id === salaId)) return { error: "Ese servicio no se hace en la sala elegida." };
  if (compatibles.length) {
    const libres = await salasLibres(salaId ? [salaId] : compatibles.map((s) => s.id), r.inicio, duracion, r.reprogramadoDe);
    if (!libres.length && !(urgencia && !salaId)) return { error: salaId ? "La sala elegida está ocupada en ese horario. Elige otra sala u otra hora." : "No hay una sala libre para ese servicio en ese horario." };
    salaId = libres[0] ?? null; // una urgencia no espera sala
  }

  const codigo = randomBytes(16).toString("hex");
  let id: number;
  try {
    id = await db.transaction(async (tx) => {
      if (r.reprogramadoDe) {
        // Se libera la hora vieja en la misma transacción: o cambian las dos cosas o ninguna.
        const [vieja] = await tx
          .update(turnos)
          .set({ estado: "reprogramado" })
          .where(and(eq(turnos.id, r.reprogramadoDe), eq(turnos.pacienteId, r.pacienteId), inArray(turnos.estado, ["pendiente", "confirmado", "ausente", "cancelado"])))
          .returning({ pack: turnos.packVendidoId });
        if (!vieja) throw new Error("NO_REPROGRAMABLE");
        const [n] = await tx.insert(turnos).values({ ...valores(), packVendidoId: vieja.pack }).returning({ id: turnos.id });
        return n.id;
      }
      const [n] = await tx.insert(turnos).values(valores()).returning({ id: turnos.id });
      return n.id;
    });
  } catch (e) {
    const t = textoError(e);
    if (t.includes("CRUCE_PROFESIONAL")) return { error: "Ese horario se acaba de ocupar. Elige otro." };
    if (t.includes("CRUCE_SALA")) return { error: "La sala se acaba de ocupar en ese horario. Elige otra hora." };
    if (t.includes("NO_REPROGRAMABLE")) return { error: "Esa cita ya no se puede reprogramar." };
    throw e;
  }
  function valores() {
    return {
      pacienteId: r.pacienteId,
      profesionalId: r.profesionalId,
      sedeId: r.sedeId,
      servicioId: r.servicioId ?? null,
      salaId,
      inicio: r.inicio,
      duracion,
      sobreturno,
      motivo: urgencia ? motivoUrgencia(r.motivo) : (r.motivo ?? null),
      notas: r.notas ?? null,
      origen: r.origen,
      reprogramadoDe: r.reprogramadoDe ?? null,
      codigo,
    };
  }

  if (r.reprogramadoDe) await cancelarRecordatorios(r.reprogramadoDe);
  if (await programarRecordatorios(id)) await procesarPendientes({ turnoId: id }).catch(() => undefined);
  if (servicio?.plantillaConsentimientoId) {
    const { solicitarAlAgendar } = await import("./solicitudes");
    await solicitarAlAgendar(id).catch((e) => console.error("Consentimiento al agendar:", e instanceof Error ? e.message : e));
  }
  return { id, codigo };
}

export type Hueco = { profesionalId: number; profesional: string; sedeId: number; sede: string; valor: string };

/** Próximos huecos reales para un servicio, repartidos: máximo `porDia` de cada día para dar opciones variadas. */
export async function buscarHuecos(o: { servicioId?: number | null; profesionalId?: number | null; sedeId?: number; desde?: string; limite?: number; porDia?: number; horasMinimas?: number; dias?: number; excepto?: string[] }): Promise<Hueco[]> {
  const { limite = 6, porDia = 3, horasMinimas = 2, dias = 30 } = o;
  const [servicio] = o.servicioId ? await db.select().from(servicios).where(eq(servicios.id, o.servicioId)) : [];
  const pros = await db
    .select({ profesionalId: profesionales.id, profesional: profesionales.nombre, sedeId: sedes.id, sede: sedes.nombre })
    .from(profesionalSedes)
    .innerJoin(profesionales, eq(profesionalSedes.profesionalId, profesionales.id))
    .innerJoin(sedes, eq(profesionalSedes.sedeId, sedes.id))
    .where(
      and(
        eq(profesionales.activo, true),
        eq(sedes.activa, true),
        o.profesionalId ? eq(profesionales.id, o.profesionalId) : undefined,
        o.sedeId ? eq(sedes.id, o.sedeId) : undefined,
        servicio?.especialidadId ? eq(profesionales.especialidadId, servicio.especialidadId) : undefined,
        sql`exists (select 1 from horarios h where h.profesional_id = ${profesionales.id} and h.sede_id = ${sedes.id})`,
      ),
    )
    .orderBy(asc(profesionales.id));
  const minimo = Date.now() + horasMinimas * 3_600_000;
  const inicio = o.desde && o.desde > hoyISO() ? o.desde : hoyISO();
  const salida: Hueco[] = [];
  const saltar = new Set(o.excepto);
  for (let i = 0; i < dias && salida.length < limite; i++) {
    const fecha = sumarDias(inicio, i);
    const delDia: Hueco[] = [];
    for (const p of pros) {
      const d = await getDisponibilidad(p.profesionalId, p.sedeId, fecha, servicio?.duracion);
      if (!d || d.bloqueo) continue;
      const salas = (await salasCompatibles(p.sedeId, servicio?.id)).map((s) => s.id);
      const libres = d.slots.filter((s) => s.estado === "libre" && desdeInputLocal(s.valor).getTime() > minimo && !saltar.has(s.valor));
      // Repartidos en la jornada (temprano, medio, tarde), no los tres primeros seguidos.
      const paso = Math.max(1, Math.floor(libres.length / porDia));
      for (let k = 0; k < libres.length && delDia.length < porDia; k += paso)
        if (!salas.length || (await salasLibres(salas, desdeInputLocal(libres[k].valor), d.duracion)).length) delDia.push({ ...p, valor: libres[k].valor });
    }
    salida.push(...delDia.sort((a, b) => a.valor.localeCompare(b.valor)).slice(0, porDia));
  }
  return salida.slice(0, limite);
}

import "server-only";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getDisponibilidad } from "./disponibilidad";
import { hoyISO, sumarDias } from "./fechas";

const { especialidades, organizacion, profesionales, profesionalSedes, sedes, turnos, pacientes } = schema;

/** El portal web viene apagado: los pacientes agendan por WhatsApp. PORTAL_WEB=si lo abre. */
export const portalAbierto = () => process.env.PORTAL_WEB === "si";

/** Cuántos días hacia adelante se puede reservar por internet. */
export const DIAS_PORTAL = 21;
/** Antelación mínima para reservar o cancelar por internet (horas). */
export const HORAS_MINIMAS = 2;

export async function getPortal(sel: { sedeId?: number; profesionalId?: number; fecha?: string }) {
  await connection();
  if (!portalAbierto()) notFound();
  const [[org], listaSedes] = await Promise.all([
    db.select({ nombre: organizacion.nombre, telefono: organizacion.telefono }).from(organizacion).limit(1),
    db.select({ id: sedes.id, nombre: sedes.nombre, direccion: sedes.direccion }).from(sedes).where(eq(sedes.activa, true)).orderBy(asc(sedes.nombre)),
  ]);
  const sede = listaSedes.find((s) => s.id === sel.sedeId) ?? null;
  const pros = sede
    ? await db
        .select({ id: profesionales.id, nombre: profesionales.nombre, especialidad: especialidades.nombre, especialidadId: especialidades.id })
        .from(profesionalSedes)
        .innerJoin(profesionales, eq(profesionalSedes.profesionalId, profesionales.id))
        .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
        .where(and(eq(profesionalSedes.sedeId, sede.id), eq(profesionales.activo, true)))
        .orderBy(asc(especialidades.nombre), asc(profesionales.nombre))
    : [];
  const pro = pros.find((p) => p.id === sel.profesionalId) ?? null;

  // Días con al menos un hueco libre (y que no estén a menos de HORAS_MINIMAS).
  const limite = Date.now() + HORAS_MINIMAS * 3_600_000;
  const dias =
    sede && pro
      ? (
          await Promise.all(
            Array.from({ length: DIAS_PORTAL }, (_, i) => sumarDias(hoyISO(), i)).map(async (fecha) => {
              const d = await getDisponibilidad(pro.id, sede.id, fecha);
              if (!d || d.bloqueo) return { fecha, libres: [] as string[] };
              const libres = d.slots.filter((s) => s.estado === "libre" && new Date(`${s.valor}:00-05:00`).getTime() > limite).map((s) => s.hora);
              return { fecha, libres };
            }),
          )
        ).filter((d) => d.libres.length > 0)
      : [];
  const dia = dias.find((d) => d.fecha === sel.fecha) ?? dias[0] ?? null;
  return { org, sedes: listaSedes, sede, pros, pro, dias, dia };
}

export async function getTurnoPorCodigo(codigo: string) {
  if (!/^[a-f0-9]{32}$/.test(codigo)) return null;
  await connection();
  if (!portalAbierto()) return null;
  const [t] = await db
    .select({
      t: turnos,
      nombre: pacientes.nombres,
      profesional: profesionales.nombre,
      especialidad: especialidades.nombre,
      sede: sedes.nombre,
      direccion: sedes.direccion,
    })
    .from(turnos)
    .innerJoin(pacientes, eq(turnos.pacienteId, pacientes.id))
    .innerJoin(profesionales, eq(turnos.profesionalId, profesionales.id))
    .innerJoin(especialidades, eq(profesionales.especialidadId, especialidades.id))
    .innerJoin(sedes, eq(turnos.sedeId, sedes.id))
    .where(eq(turnos.codigo, codigo));
  if (!t) return null;
  const activo = t.t.estado === "pendiente" || t.t.estado === "confirmado";
  return { ...t, activo, cancelable: activo && t.t.inicio.getTime() > Date.now() + HORAS_MINIMAS * 3_600_000 };
}

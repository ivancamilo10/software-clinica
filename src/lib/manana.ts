import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";
import { fmtFecha, fmtHora, hoyISO, rangoDia } from "./fechas";
import { sinAlergias } from "./hc-legal";
import { getHuecos } from "./huecos";
import type { Dia, Pendiente } from "./manana-texto";
import { puede, type Rol } from "./permisos";
import { getPorRevisar } from "./seguimiento";

type Dato = { texto: string; tono: "alerta" | "bien" | "normal" };
type Fila = { id: number; pacienteId: number; profesionalId: number; estado: string; inicio: string; alergias: string | null; ultima: string | null; ultimoServicio: string | null; faltas: number; sinConsentimiento: boolean; cumple: boolean; retoque: boolean };

/**
 * Lo que conviene saber antes de empezar el día y antes de abrirle la puerta a cada paciente.
 * Lo clínico sólo sale para las citas propias: ese profesional ya es su tratante.
 */
export async function getManana(u: { rol: Rol; profesionalId?: number | null }, sedeId: number): Promise<{ dia: Dia; pendientes: Pendiente[]; fichas: Record<number, Dato[]> }> {
  await connection();
  const { inicio, fin } = rangoDia(hoyISO());
  const lista = filas<Fila>(
    await db.execute(sql`
      select t.id, t.paciente_id as "pacienteId", t.profesional_id as "profesionalId", t.estado::text as estado, t.inicio, p.alergias, a.inicio as ultima, a.servicio as "ultimoServicio",
        (select count(*)::int from turnos f where f.paciente_id = p.id and f.estado = 'ausente' and f.inicio > now() - interval '1 year') as faltas,
        s.plantilla_consentimiento_id is not null and not exists (select 1 from consentimientos_firmados cf where cf.turno_id = t.id and cf.decision = 'acepta') as "sinConsentimiento",
        to_char(p.fecha_nacimiento, 'MMDD') = to_char(now() at time zone 'America/Bogota', 'MMDD') as cumple,
        exists (select 1 from retoques r where r.paciente_id = p.id and r.estado <> 'cancelado' and r.fecha between (now() at time zone 'America/Bogota')::date - 30 and (now() at time zone 'America/Bogota')::date + 14) as retoque
      from turnos t join pacientes p on p.id = t.paciente_id left join servicios s on s.id = t.servicio_id
      left join lateral (
        select coalesce(v.inicio, p.ultima_atencion::timestamp at time zone 'America/Bogota') as inicio, v.servicio
        from (select 1) x left join lateral (select o.inicio, os.nombre as servicio from turnos o left join servicios os on os.id = o.servicio_id where o.paciente_id = p.id and o.estado = 'atendido' and o.inicio < t.inicio and o.id <> t.id order by o.inicio desc limit 1) v on true
      ) a on true
      where t.sede_id = ${sedeId} and t.inicio >= ${inicio.toISOString()} and t.inicio < ${fin.toISOString()} and t.estado not in ('cancelado', 'reprogramado')
        ${u.profesionalId ? sql`and t.profesional_id = ${u.profesionalId}` : sql``}
      order by t.inicio`),
  );
  const porAtender = lista.filter((t) => ["pendiente", "confirmado", "en_sala", "en_atencion"].includes(t.estado));
  const [avisos, huecos, [bio]] = await Promise.all([
    getPorRevisar(),
    puede(u.rol, "agendar") ? getHuecos(sedeId) : [],
    filas<{ n: number }>(await db.execute(sql`select count(*)::int as n from biopsias where estado = 'pendiente' and tomada_en < now() - interval '7 days' ${u.profesionalId ? sql`and paciente_id in (select paciente_id from turnos where profesional_id = ${u.profesionalId})` : sql``}`)),
  ]);

  // La administradora ve todos; cada médico, los de sus pacientes.
  const revisar = u.rol === "medico" ? avisos.filter((a) => a.profesionalId === u.profesionalId) : avisos;
  const pendientes: Pendiente[] = [
    { clave: "revisar", n: revisar.length, uno: "Un paciente necesita que lo revises después de su procedimiento", varios: "# pacientes necesitan que los revises después de su procedimiento", href: "/seguimiento", urgente: true },
    { clave: "consentimiento", n: porAtender.filter((t) => t.sinConsentimiento).length, uno: "Falta firmar un consentimiento para hoy", varios: "Faltan # consentimientos por firmar para hoy", href: "/agenda?vista=lista", urgente: true },
    { clave: "biopsias", n: bio?.n ?? 0, uno: "Una biopsia lleva más de una semana sin resultado", varios: "# biopsias llevan más de una semana sin resultado", href: "/tareas" },
    { clave: "confirmar", n: porAtender.filter((t) => t.estado === "pendiente").length, uno: "Una cita de hoy no está confirmada", varios: "# citas de hoy no están confirmadas", href: "/agenda?vista=lista" },
    { clave: "huecos", n: huecos.length, uno: "Se liberó una hora que puedes ofrecer", varios: "Se liberaron # horas que puedes ofrecer", href: "/huecos" },
  ].filter((p) => p.n > 0);

  const fichas: Record<number, Dato[]> = {};
  for (const t of lista) {
    const propia = !!u.profesionalId && t.profesionalId === u.profesionalId;
    fichas[t.id] = [
      propia && t.alergias && !sinAlergias(t.alergias) && { texto: `Alergias: ${t.alergias.slice(0, 80)}`, tono: "alerta" as const },
      t.sinConsentimiento && porAtender.includes(t) && { texto: "Falta el consentimiento", tono: "alerta" as const },
      t.cumple && { texto: "Hoy cumple años", tono: "bien" as const },
      !t.ultima && { texto: "Primera vez", tono: "bien" as const },
      t.ultima && { texto: `Última visita: ${fmtFecha(new Date(t.ultima))}${propia && t.ultimoServicio ? `, ${t.ultimoServicio}` : ""}`, tono: "normal" as const },
      propia && t.retoque && { texto: "Le toca el retoque", tono: "normal" as const },
      t.faltas > 1 && { texto: `Faltó ${t.faltas} veces este año`, tono: "normal" as const },
    ].filter((x) => !!x);
  }
  return {
    dia: { citas: lista.length, porAtender: porAtender.length, primera: lista[0] ? fmtHora(new Date(lista[0].inicio)) : null, ultima: lista.length ? fmtHora(new Date(lista.at(-1)!.inicio)) : null, nuevos: porAtender.filter((t) => !t.ultima).length },
    pendientes,
    fichas,
  };
}

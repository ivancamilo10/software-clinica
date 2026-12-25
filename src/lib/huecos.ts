import "server-only";
import { connection } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { retoquesPorAgendar } from "./aplicaciones";
import { validarTurno } from "./disponibilidad";
import { filas } from "./facturacion";
import { fmtDiaISO, fmtFecha, hoyISO } from "./fechas";
import { elegirCandidatos, sueleFaltar, type Candidato } from "./huecos-reglas";
import { getPorRecuperar } from "./recuperar";

const DIAS = 14;
type Liberado = { id: number; inicio: Date; duracion: number; profesionalId: number; profesional: string; servicio: string | null };

/** Horas de citas canceladas o movidas en las próximas dos semanas que nadie ha tomado y en las que se atiende. */
export async function getHuecos(sedeId: number): Promise<Liberado[]> {
  await connection();
  const lista = filas<Omit<Liberado, "inicio"> & { inicio: string }>(
    await db.execute(sql`
      select distinct on (t.inicio, t.profesional_id) t.id, t.inicio, t.duracion, t.profesional_id as "profesionalId", pr.nombre as profesional, s.nombre as servicio
      from turnos t join profesionales pr on pr.id = t.profesional_id and pr.activo left join servicios s on s.id = t.servicio_id
      where t.sede_id = ${sedeId} and t.estado in ('cancelado', 'reprogramado') and not t.sobreturno
        and t.inicio > now() + interval '1 hour' and t.inicio < now() + make_interval(days => ${DIAS})
        and not exists (select 1 from turnos o where o.profesional_id = t.profesional_id and o.estado not in ('cancelado', 'reprogramado')
          and o.inicio < t.inicio + t.duracion * interval '1 minute' and o.inicio + o.duracion * interval '1 minute' > t.inicio)
      order by t.inicio, t.profesional_id, t.duracion desc limit 30`),
  ).map((h) => ({ ...h, inicio: new Date(h.inicio) }));
  const libres = await Promise.all(lista.map((h) => validarTurno({ ...h, sedeId, sobreturno: false })));
  // Dos citas canceladas que se cruzaban son un solo espacio.
  return lista
    .filter((_, i) => !libres[i])
    .filter((h, i, l) => !l.slice(0, i).some((o) => o.profesionalId === h.profesionalId && o.inicio.getTime() + o.duracion * 60_000 > h.inicio.getTime()));
}

export type EnEspera = { id: number; pacienteId: number; paciente: string; servicio: string | null; nota: string | null; creadoEn: string };

/** Quienes pidieron venir antes. Salen solos de la lista al darles una cita. */
export async function getListaEspera(sedeId: number) {
  await connection();
  return filas<EnEspera & { servicioId: number | null; duracion: number | null }>(
    await db.execute(sql`
      select e.id, e.paciente_id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, e.servicio_id as "servicioId", s.nombre as servicio, s.duracion, e.nota, e.creado_en as "creadoEn"
      from lista_espera e join pacientes p on p.id = e.paciente_id left join servicios s on s.id = e.servicio_id
      where e.sede_id = ${sedeId} and e.cerrada_en is null and p.archivado_en is null
        and not exists (select 1 from turnos t where t.paciente_id = e.paciente_id and t.creado_en > e.creado_en and t.estado not in ('cancelado', 'reprogramado'))
      order by e.creado_en`),
  );
}

type Ficha = { id: number; nombre: string; telefono: string | null; autoriza: boolean; excluir: boolean; faltas: number; cerradas: number };

export async function getHuecosConCandidatos(sedeId: number) {
  const [huecos, espera] = await Promise.all([getHuecos(sedeId), getListaEspera(sedeId)]);
  const futuras = filas<{ id: number; pacienteId: number; profesionalId: number; servicioId: number | null; duracion: number; inicio: string }>(
    await db.execute(sql`
      select t.id, t.paciente_id as "pacienteId", t.profesional_id as "profesionalId", t.servicio_id as "servicioId", t.duracion, t.inicio from turnos t
      where t.sede_id = ${sedeId} and t.estado in ('pendiente', 'confirmado') and not t.sobreturno and t.inicio > now() and t.inicio < now() + interval '75 days' order by t.inicio limit 400`),
  ).map((t) => ({ ...t, inicio: new Date(t.inicio) }));
  const ofertas = huecos.length
    ? filas<{ turnoId: number; pacienteId: number; respuesta: string }>(await db.execute(sql`select turno_id as "turnoId", paciente_id as "pacienteId", respuesta from ofertas_hueco where turno_id in (${sql.join(huecos.map((h) => h.id), sql`, `)})`))
    : [];
  const [retoques, recuperar] = huecos.length ? await Promise.all([retoquesPorAgendar(), getPorRecuperar(3)]) : [[], { porEscribir: [] }];

  const citaDe = (id: number) => futuras.find((t) => t.pacienteId === id);
  const candidatos: Candidato[] = [
    ...espera.map((e): Candidato => {
      const c = citaDe(e.pacienteId);
      return { pacienteId: e.pacienteId, origen: "espera", motivo: `Pidió venir antes${e.nota ? `: ${e.nota}` : ""}`, servicioId: e.servicioId ?? c?.servicioId, duracion: e.duracion ?? c?.duracion, profesionalId: c?.profesionalId, cita: c && { id: c.id, inicio: c.inicio } };
    }),
    ...retoques.map((r): Candidato => ({ pacienteId: r.paciente_id, origen: "retoque", motivo: `Le toca el retoque hacia el ${fmtDiaISO(r.fecha)}` })),
    ...futuras.map((t): Candidato => ({ pacienteId: t.pacienteId, origen: "cita", motivo: `Tiene cita el ${fmtFecha(t.inicio)} y podría adelantarla`, profesionalId: t.profesionalId, servicioId: t.servicioId, duracion: t.duracion, cita: { id: t.id, inicio: t.inicio } })),
    ...recuperar.porEscribir.slice(0, 40).map((p): Candidato => ({ pacienteId: p.id, origen: "ausente", motivo: `No viene desde el ${fmtFecha(new Date(p.ultima))}` })),
  ];
  const ids = [...new Set(candidatos.map((c) => c.pacienteId))];
  const fichas = new Map(
    (huecos.length && ids.length
      ? filas<Ficha>(
          await db.execute(sql`
            select p.id, p.nombres || ' ' || p.apellidos as nombre, coalesce(p.telefono_whatsapp, p.telefono) as telefono, p.canal_recordatorio is not null as autoriza,
              p.es_prueba or p.archivado_en is not null
                or coalesce((select c.tipo = 'no_escribir' from contactos_recuperacion c where c.paciente_id = p.id and c.tipo <> 'escrito' order by c.fecha desc, c.id desc limit 1), false) as excluir,
              (select count(*)::int from turnos t where t.paciente_id = p.id and t.estado = 'ausente' and t.inicio > now() - interval '1 year') as faltas,
              (select count(*)::int from turnos t where t.paciente_id = p.id and t.estado in ('ausente', 'atendido') and t.inicio > now() - interval '1 year') as cerradas
            from pacientes p where p.id in (${sql.join(ids, sql`, `)})`),
        )
      : []
    ).map((f) => [f.id, f]),
  );
  const fuera = [...fichas.values()].filter((f) => f.excluir).map((f) => f.id);

  return {
    espera,
    huecos: huecos.map((h) => {
      const suyas = ofertas.filter((o) => o.turnoId === h.id);
      const ese = hoyISO(h.inicio);
      const mismoDia = futuras.filter((t) => hoyISO(t.inicio) === ese).map((t) => t.pacienteId);
      const no = new Set([...fuera, ...mismoDia, ...suyas.filter((o) => o.respuesta === "no").map((o) => o.pacienteId)]);
      return {
        ...h,
        candidatos: elegirCandidatos(h, candidatos, (id) => fichas.get(id)?.faltas ?? 0, no).map((c) => ({ ...c, ficha: fichas.get(c.pacienteId)!, escrito: suyas.some((o) => o.pacienteId === c.pacienteId) })),
      };
    }),
  };
}

export type PorConfirmar = { id: number; pacienteId: number; paciente: string; telefono: string | null; autoriza: boolean; inicio: Date; faltas: number; cerradas: number };

/** Citas de los próximos siete días sin confirmar, de quienes ya han faltado. */
export async function getPorConfirmar(sedeId: number): Promise<PorConfirmar[]> {
  await connection();
  return filas<Omit<PorConfirmar, "inicio"> & { inicio: string; ultimaFalto: boolean }>(
    await db.execute(sql`
      select t.id, p.id as "pacienteId", p.nombres || ' ' || p.apellidos as paciente, coalesce(p.telefono_whatsapp, p.telefono) as telefono, p.canal_recordatorio is not null as autoriza, t.inicio, h.faltas, h.cerradas, h.ultima_falto as "ultimaFalto"
      from turnos t join pacientes p on p.id = t.paciente_id
      join lateral (select count(*) filter (where v.estado = 'ausente')::int as faltas, count(*)::int as cerradas, (array_agg(v.estado::text order by v.inicio desc))[1] = 'ausente' as ultima_falto
        from turnos v where v.paciente_id = p.id and v.estado in ('ausente', 'atendido') and v.inicio > now() - interval '1 year') h on h.faltas > 0
      where t.sede_id = ${sedeId} and t.estado = 'pendiente' and t.inicio > now() and t.inicio < now() + interval '7 days' and not p.es_prueba
      order by t.inicio limit 40`),
  )
    .filter((x) => sueleFaltar(x.faltas, x.cerradas, x.ultimaFalto))
    .map((x) => ({ ...x, inicio: new Date(x.inicio) }));
}

/** Horas liberadas que se ofrecieron y terminó tomando alguien a quien se le escribió, en 30 días. */
export async function huecosRecuperados(sedeId: number) {
  const [r] = filas<{ n: number }>(
    await db.execute(sql`
      select count(distinct o.turno_id)::int as n from ofertas_hueco o join turnos v on v.id = o.turno_id
      join turnos t on t.paciente_id = o.paciente_id and t.profesional_id = v.profesional_id and t.creado_en > o.fecha and t.estado not in ('cancelado', 'reprogramado')
        and t.inicio >= v.inicio and t.inicio < v.inicio + v.duracion * interval '1 minute'
      where v.sede_id = ${sedeId} and o.fecha > now() - interval '30 days'`),
  );
  return r?.n ?? 0;
}

export const serviciosActivos = () => db.select({ id: schema.servicios.id, nombre: schema.servicios.nombre }).from(schema.servicios).where(eq(schema.servicios.activo, true)).orderBy(asc(schema.servicios.nombre));

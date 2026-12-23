import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";

export const MESES = ["3", "6", "12"] as const;
/** Después de escribirle, no vuelve a salir en la lista por este tiempo. */
const DIAS_ESPERA = 60;

export type PorRecuperar = { id: number; nombre: string; telefono: string | null; autoriza: boolean; ultima: string; visitas: number; servicio: string | null; escrito: string | null; noEscribir: boolean };

/** Quienes vinieron, llevan meses sin volver y no tienen cita. Primero los que más veces han venido. */
export async function getPorRecuperar(meses: number) {
  await connection();
  const lista = filas<PorRecuperar>(
    await db.execute(sql`
      select p.id, p.nombres || ' ' || p.apellidos as nombre, coalesce(p.telefono_whatsapp, p.telefono) as telefono, p.canal_recordatorio is not null as autoriza,
        greatest(v.ultima, p.ultima_atencion::timestamp at time zone 'America/Bogota') as ultima, v.visitas, s.nombre as servicio,
        (select max(c.fecha) from contactos_recuperacion c where c.paciente_id = p.id and c.tipo = 'escrito' and c.fecha > now() - make_interval(days => ${DIAS_ESPERA})) as escrito,
        coalesce((select c.tipo = 'no_escribir' from contactos_recuperacion c where c.paciente_id = p.id and c.tipo <> 'escrito' order by c.fecha desc, c.id desc limit 1), false) as "noEscribir"
      from pacientes p
      join lateral (select max(t.inicio) as ultima, count(*)::int as visitas, (array_agg(t.servicio_id order by t.inicio desc))[1] as servicio_id from turnos t where t.paciente_id = p.id and t.estado = 'atendido') v on v.visitas > 0 or p.ultima_atencion is not null
      left join servicios s on s.id = v.servicio_id
      where p.archivado_en is null and not p.es_prueba
        and greatest(v.ultima, p.ultima_atencion::timestamp at time zone 'America/Bogota') < now() - make_interval(months => ${meses})
        and not exists (select 1 from turnos t where t.paciente_id = p.id and t.inicio > now() and t.estado in ('pendiente', 'confirmado'))
      order by v.visitas desc, ultima desc limit 300`),
  );
  // Volvieron: agendaron después de que se les escribió.
  const [r] = filas<{ escritos: number; volvieron: number }>(
    await db.execute(sql`
      select count(*)::int as escritos, count(*) filter (where exists (select 1 from turnos t where t.paciente_id = x.paciente_id and t.creado_en > x.primero and t.estado not in ('cancelado', 'reprogramado')))::int as volvieron
      from (select paciente_id, min(fecha) as primero from contactos_recuperacion where tipo = 'escrito' and fecha > now() - interval '6 months' group by 1) x`),
  );
  return {
    porEscribir: lista.filter((x) => !x.escrito && !x.noEscribir),
    escritos: lista.filter((x) => x.escrito && !x.noEscribir),
    noEscribir: lista.filter((x) => x.noEscribir),
    resultado: r ?? { escritos: 0, volvieron: 0 },
  };
}

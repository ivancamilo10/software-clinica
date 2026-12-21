import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";

type Fila = Record<string, string | number | null>;
const q = async (s: ReturnType<typeof sql>) => filas<Fila>(await db.execute(s));

/**
 * Tareas que el sistema calcula solo cada vez que se abre la página (no hay nada que programar):
 * lo vencido de hoy aparece, lo resuelto desaparece.
 */
export async function getTareas(opts: { clinicas: boolean }) {
  await connection();
  const nombre = sql`p.nombres || ' ' || p.apellidos`;

  const cumpleanos = await q(sql`
    select p.id, ${nombre} as paciente, p.telefono,
      (extract(year from current_date) - extract(year from p.fecha_nacimiento))::int as edad,
      to_char(p.fecha_nacimiento, 'DD/MM') as dia
    from pacientes p
    where p.fecha_nacimiento is not null
      and ((p.fecha_nacimiento + ((extract(year from current_date) - extract(year from p.fecha_nacimiento))::int * interval '1 year'))::date between current_date and current_date + 7)
    order by to_char(p.fecha_nacimiento, 'MMDD') limit 30`);

  const presupuestos = await q(sql`
    select pr.id, ${nombre} as paciente, p.telefono, pr.titulo, pr.estado,
      (current_date - pr.creado_en::date)::int as dias
    from presupuestos pr join pacientes p on p.id = pr.paciente_id
    where pr.estado in ('borrador', 'enviado') and pr.creado_en < now() - interval '7 days'
    order by pr.creado_en limit 30`);

  const saldos = await q(sql`
    select pr.id, ${nombre} as paciente, p.telefono, pr.titulo,
      (coalesce((select sum(i.cantidad * i.precio_unitario) from presupuesto_items i where i.presupuesto_id = pr.id), 0) - pr.descuento
       - coalesce((select sum(pg.monto) from presupuesto_abonos a join pagos pg on pg.id = a.pago_id where a.presupuesto_id = pr.id and pg.estado = 'pagado'), 0))::float as saldo
    from presupuestos pr join pacientes p on p.id = pr.paciente_id
    where pr.estado = 'aceptado' order by pr.aceptado_en limit 60`);

  const packs = await q(sql`
    select pv.id, ${nombre} as paciente, p.telefono, pv.vence_en as vence,
      (pv.sesiones - (select count(*) from turnos t where t.pack_vendido_id = pv.id and t.estado = 'atendido'))::int as faltan
    from packs_vendidos pv join pacientes p on p.id = pv.paciente_id
    where not pv.anulado and pv.vence_en between current_date and current_date + 15
      and pv.sesiones > (select count(*) from turnos t where t.pack_vendido_id = pv.id and t.estado = 'atendido')
    order by pv.vence_en limit 30`);

  const sinEncuesta = await q(sql`
    select count(*)::int as n from turnos t
    where t.estado = 'atendido' and t.inicio > now() - interval '30 days'
      and not exists (select 1 from encuestas e where e.turno_id = t.id)`);

  let biopsias: Fila[] = [];
  let lesiones: Fila[] = [];
  if (opts.clinicas) {
    biopsias = await q(sql`
      select b.id, b.paciente_id, ${nombre} as paciente, b.sitio, (current_date - b.tomada_en::date)::int as dias
      from biopsias b join pacientes p on p.id = b.paciente_id
      where b.estado = 'pendiente' and b.tomada_en < now() - interval '7 days'
      order by b.tomada_en limit 30`);
    lesiones = await q(sql`
      select l.id, l.paciente_id, ${nombre} as paciente, l.zona, l.tipo,
        (current_date - coalesce((select max(s.fecha) from lesion_seguimientos s where s.lesion_id = l.id), l.creada_en)::date)::int as dias
      from lesiones l join pacientes p on p.id = l.paciente_id
      where l.estado = 'vigilancia'
        and coalesce((select max(s.fecha) from lesion_seguimientos s where s.lesion_id = l.id), l.creada_en) < now() - interval '90 days'
      order by dias desc limit 30`);
  }

  return { cumpleanos, presupuestos, saldos: saldos.filter((s) => Number(s.saldo) > 0), packs, sinEncuesta: Number(sinEncuesta[0]?.n ?? 0), biopsias, lesiones };
}

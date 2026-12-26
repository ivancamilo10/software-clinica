import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { recaudadoAnterior } from "./anterior";
import { filas } from "./facturacion";
import { rangoDia, sumarDias } from "./fechas";

export type FiltroIndicadores = { desde: string; hasta: string; sedeId?: number; profesionalId?: number; servicioId?: number };

const uno = async <T>(q: ReturnType<typeof sql>) => filas<T>(await db.execute(q))[0];
const todos = async <T>(q: ReturnType<typeof sql>) => filas<T>(await db.execute(q));

export async function getIndicadores(f: FiltroIndicadores) {
  await connection();
  const calcular = async (desde: string, hasta: string) => {
    const ini = rangoDia(desde).inicio.toISOString();
    const fin = rangoDia(hasta).fin.toISOString();
    const t = sql`t.inicio >= ${ini} and t.inicio < ${fin} ${f.sedeId ? sql`and t.sede_id = ${f.sedeId}` : sql``} ${f.profesionalId ? sql`and t.profesional_id = ${f.profesionalId}` : sql``} ${f.servicioId ? sql`and t.servicio_id = ${f.servicioId}` : sql``}`;
    const porTurno = f.profesionalId || f.servicioId;
    const [citas, pacientes, dinero, fe, cons, antes] = await Promise.all([
      uno<{ agendadas: number; confirmadas: number; atendidas: number; canceladas: number; ausentes: number; whatsapp: number; portal: number }>(sql`
        select count(*) filter (where t.estado <> 'reprogramado')::int as agendadas, count(*) filter (where t.estado in ('confirmado', 'en_sala', 'en_atencion', 'atendido'))::int as confirmadas,
          count(*) filter (where t.estado = 'atendido')::int as atendidas, count(*) filter (where t.estado = 'cancelado')::int as canceladas, count(*) filter (where t.estado = 'ausente')::int as ausentes,
          count(*) filter (where t.origen = 'whatsapp')::int as whatsapp, count(*) filter (where t.origen = 'portal')::int as portal
        from turnos t where ${t}`),
      // Nuevo = su primera cita atendida en la consulta cae dentro del período.
      uno<{ nuevos: number; recurrentes: number }>(sql`
        with vistos as (select distinct t.paciente_id as id from turnos t where t.estado = 'atendido' and ${t})
        select count(*) filter (where primera >= ${ini})::int as nuevos, count(*) filter (where primera < ${ini})::int as recurrentes
        from (select v.id, (select min(x.inicio) from turnos x where x.paciente_id = v.id and x.estado = 'atendido') as primera from vistos v) q`),
      uno<{ ingresos: number; productos: number }>(sql`
        select coalesce((select sum(p.monto) from pagos p ${porTurno ? sql`join turnos t on t.id = p.turno_id` : sql``} where p.estado = 'pagado' and p.metodo <> 'saldo' and p.fecha >= ${ini} and p.fecha < ${fin}
            ${f.sedeId ? sql`and p.sede_id = ${f.sedeId}` : sql``} ${f.profesionalId ? sql`and t.profesional_id = ${f.profesionalId}` : sql``} ${f.servicioId ? sql`and t.servicio_id = ${f.servicioId}` : sql``}), 0)::float as ingresos,
          ${porTurno ? sql`0` : sql`coalesce((select sum(v.total) from ventas_productos v where not v.anulada and v.fecha >= ${ini} and v.fecha < ${fin} ${f.sedeId ? sql`and v.sede_id = ${f.sedeId}` : sql``}), 0)`}::float as productos`),
      uno<{ facturado: number; facturas: number; rechazadas: number }>(sql`
        select coalesce(sum(e.total) filter (where e.estado = 'aceptada'), 0)::float as facturado, count(*) filter (where e.estado = 'aceptada')::int as facturas, count(*) filter (where e.estado = 'rechazada')::int as rechazadas
        from facturas_electronicas e ${porTurno ? sql`join turnos t on t.id = e.turno_id` : sql``} where e.creado_en >= ${ini} and e.creado_en < ${fin}
          ${f.sedeId ? sql`and e.sede_id = ${f.sedeId}` : sql``} ${f.profesionalId ? sql`and t.profesional_id = ${f.profesionalId}` : sql``} ${f.servicioId ? sql`and t.servicio_id = ${f.servicioId}` : sql``}`),
      uno<{ firmados: number; pendientes: number }>(sql`
        select (select count(*) from consentimientos_firmados c where c.fecha >= ${ini} and c.fecha < ${fin} ${f.profesionalId ? sql`and c.profesional_id = ${f.profesionalId}` : sql``} ${f.servicioId ? sql`and c.servicio_id = ${f.servicioId}` : sql``})::int as firmados,
          (select count(*) from solicitudes_consentimiento s where s.estado = 'pendiente' and s.creado_en >= ${ini} and s.creado_en < ${fin} ${f.profesionalId ? sql`and s.profesional_id = ${f.profesionalId}` : sql``} ${f.servicioId ? sql`and s.servicio_id = ${f.servicioId}` : sql``})::int as pendientes`),
      // Las cajas del software anterior no dicen profesional ni servicio: con esos filtros no cuentan.
      porTurno ? 0 : recaudadoAnterior(desde, hasta, f.sedeId),
    ]);
    const cerradas = citas.atendidas + citas.ausentes;
    return { ...citas, ...pacientes, ...dinero, ingresos: dinero.ingresos + antes, ...fe, ...cons, inasistencia: cerradas ? (citas.ausentes / cerradas) * 100 : 0 };
  };
  const dias = Math.round((Date.parse(f.hasta) - Date.parse(f.desde)) / 86_400_000) + 1;
  const ini = rangoDia(f.desde).inicio.toISOString();
  const fin = rangoDia(f.hasta).fin.toISOString();
  const cond = sql`t.inicio >= ${ini} and t.inicio < ${fin} ${f.sedeId ? sql`and t.sede_id = ${f.sedeId}` : sql``} ${f.profesionalId ? sql`and t.profesional_id = ${f.profesionalId}` : sql``} ${f.servicioId ? sql`and t.servicio_id = ${f.servicioId}` : sql``}`;
  const [actual, previo, serie, porServicio, porProfesional, inventario] = await Promise.all([
    calcular(f.desde, f.hasta),
    calcular(sumarDias(f.desde, -dias), sumarDias(f.desde, -1)),
    todos<{ dia: string; atendidas: number; ausentes: number; otras: number }>(sql`
      select to_char(d, 'YYYY-MM-DD') as dia, count(t.id) filter (where t.estado = 'atendido')::int as atendidas, count(t.id) filter (where t.estado = 'ausente')::int as ausentes,
        count(t.id) filter (where t.estado not in ('atendido', 'ausente', 'cancelado', 'reprogramado'))::int as otras
      from generate_series(${f.desde}::date, ${f.hasta}::date, '1 day') d
      left join turnos t on (t.inicio at time zone 'America/Bogota')::date = d::date and ${cond} group by d order by d`),
    todos<{ nombre: string; n: number; ingresos: number }>(sql`
      select coalesce(s.nombre, 'Sin servicio') as nombre, count(*)::int as n, coalesce(sum((select sum(p.monto) from pagos p where p.turno_id = t.id and p.estado = 'pagado')), 0)::float as ingresos
      from turnos t left join servicios s on s.id = t.servicio_id where t.estado = 'atendido' and ${cond} group by s.nombre order by n desc limit 8`),
    todos<{ nombre: string; atendidas: number; ausentes: number }>(sql`
      select p.nombre, count(*) filter (where t.estado = 'atendido')::int as atendidas, count(*) filter (where t.estado = 'ausente')::int as ausentes
      from turnos t join profesionales p on p.id = t.profesional_id where ${cond} group by p.nombre order by atendidas desc limit 10`),
    todos<{ nombre: string; stock: number; minimo: number }>(sql`
      select * from (select p.nombre, p.stock_minimo as minimo, coalesce((select sum(m.cantidad) from movimientos_inventario m where m.producto_id = p.id ${f.sedeId ? sql`and m.sede_id = ${f.sedeId}` : sql``}), 0)::int as stock
        from productos p where p.activo) x where stock <= minimo order by stock limit 12`),
  ]);
  return { actual, previo, serie, porServicio, porProfesional, inventario, dias };
}

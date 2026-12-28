import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getMesesAnteriores } from "./anterior";
import { filas } from "./facturacion";
import { rangoDia } from "./fechas";

/** Suma o resta meses a un YYYY-MM. */
export function moverMes(mes: string, delta: number) {
  const [y, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
export const nombreMes = (mes: string, largo = true) =>
  new Intl.DateTimeFormat("es-CO", { month: largo ? "long" : "short", ...(largo && { year: "numeric" }), timeZone: "UTC" }).format(new Date(`${mes}-15T00:00:00Z`)).replace(".", "");
/** Último día de un mes, YYYY-MM-DD. */
export const finDeMes = (mes: string) => new Date(Date.parse(`${moverMes(mes, 1)}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const todos = async <T>(q: ReturnType<typeof sql>) => filas<T>(await db.execute(q));

export type MesFinanzas = { mes: string; ingresos: number; gastos: number; atendidas: number; ausentes: number; canceladas: number };

/**
 * Dinero y pacientes de los últimos meses, hasta `mes` incluido. «Ingresos» es lo efectivamente cobrado: atenciones y
 * productos; los registros históricos a terceros no cuentan hasta que se reciben. Incluye lo cargado del software anterior. Sin sede, suma todas.
 */
export async function getFinanzas(mes: string, cuantos = 6, sedeId?: number) {
  const primero = moverMes(mes, 1 - cuantos);
  const ini = rangoDia(`${primero}-01`).inicio.toISOString();
  const fin = rangoDia(finDeMes(mes)).fin.toISOString();
  const iniMes = rangoDia(`${mes}-01`).inicio.toISOString();
  const sede = (t: string) => (sedeId ? sql`and ${sql.raw(t)}.sede_id = ${sedeId}` : sql``);
  const m = (campo: string) => sql.raw(`to_char(${campo} at time zone 'America/Bogota', 'YYYY-MM')`);
  const [dinero, gastos, citas, metodos, servicios, antes] = await Promise.all([
    todos<{ mes: string; v: number }>(sql`select mes, sum(v)::float as v from (
        select ${m("p.fecha")} as mes, p.monto as v from pagos p where p.estado = 'pagado' and p.metodo <> 'saldo' and p.fecha >= ${ini} and p.fecha < ${fin} ${sede("p")}
        union all select ${m("v.fecha")}, v.total from ventas_productos v where not v.anulada and v.fecha >= ${ini} and v.fecha < ${fin} ${sede("v")}) x group by mes`),
    todos<{ mes: string; v: number }>(sql`select ${m("e.fecha")} as mes, sum(e.monto)::float as v from egresos e where not e.anulado and e.fecha >= ${ini} and e.fecha < ${fin} ${sede("e")} group by 1`),
    todos<{ mes: string; atendidas: number; ausentes: number; canceladas: number }>(sql`select ${m("t.inicio")} as mes, count(*) filter (where t.estado = 'atendido')::int as atendidas, count(*) filter (where t.estado = 'ausente')::int as ausentes, count(*) filter (where t.estado = 'cancelado')::int as canceladas
      from turnos t where t.inicio >= ${ini} and t.inicio < ${fin} ${sede("t")} group by 1`),
    todos<{ metodo: string; v: number }>(sql`select metodo, sum(v)::float as v from (
        select p.metodo::text as metodo, p.monto as v from pagos p where p.estado = 'pagado' and p.metodo <> 'saldo' and p.fecha >= ${iniMes} and p.fecha < ${fin} ${sede("p")}
        union all select v.metodo::text, v.total from ventas_productos v where not v.anulada and v.fecha >= ${iniMes} and v.fecha < ${fin} ${sede("v")}) x group by metodo`),
    todos<{ nombre: string; n: number; v: number }>(sql`select coalesce(s.nombre, 'Otros cobros') as nombre, count(distinct p.turno_id)::int as n, sum(p.monto)::float as v
      from pagos p left join turnos t on t.id = p.turno_id left join servicios s on s.id = t.servicio_id
      where p.estado = 'pagado' and p.metodo <> 'saldo' and p.fecha >= ${iniMes} and p.fecha < ${fin} ${sede("p")} group by 1 order by v desc limit 6`),
    getMesesAnteriores(sedeId, primero, mes),
  ]);
  const meses: MesFinanzas[] = Array.from({ length: cuantos }, (_, i) => {
    const k = moverMes(primero, i);
    const c = citas.find((x) => x.mes === k);
    const a = antes.find((x) => x.mes === k);
    return {
      mes: k,
      ingresos: (dinero.find((x) => x.mes === k)?.v ?? 0) + (a?.ingresos ?? 0),
      gastos: gastos.find((x) => x.mes === k)?.v ?? 0,
      atendidas: (c?.atendidas ?? 0) + (a?.atendidas ?? 0),
      ausentes: (c?.ausentes ?? 0) + (a?.ausentes ?? 0),
      canceladas: (c?.canceladas ?? 0) + (a?.suspendidas ?? 0),
    };
  });
  return { meses, metodos, servicios };
}

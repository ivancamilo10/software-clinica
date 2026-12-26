import "server-only";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { filas } from "./facturacion";

const { cajasAnteriores } = schema;

export type MesAnterior = { mes: string; ingresos: number; cajas: number; citas: number; atendidas: number; llegaron: number; confirmadas: number; sinConfirmar: number; ausentes: number; suspendidas: number };

/** Lo que traía el software anterior, mes a mes. Las ventas informadas mandan sobre la suma de cajas cerradas. Sin sede, suma todas. */
export async function getMesesAnteriores(sedeId?: number, desde = "0000-00", hasta = "9999-99") {
  const sede = sedeId ? sql`where sede_id = ${sedeId}` : sql``;
  return filas<MesAnterior>(
    await db.execute(sql`
      select mes, coalesce(m.ventas, c.v, 0)::float as ingresos, coalesce(c.n, 0)::int as cajas, coalesce(m.citas, 0)::int as citas, coalesce(m.atendidas, 0)::int as atendidas,
        coalesce(m.llegaron, 0)::int as llegaron, coalesce(m.confirmadas, 0)::int as confirmadas, coalesce(m.sin_confirmar, 0)::int as "sinConfirmar",
        coalesce(m.ausentes, 0)::int as ausentes, coalesce(m.suspendidas, 0)::int as suspendidas
      from (select to_char(fecha, 'YYYY-MM') as mes, sum(recaudado) as v, count(*) as n from cajas_anteriores ${sede} group by 1) c
      full join (select mes, sum(ventas) as ventas, sum(citas) as citas, sum(atendidas) as atendidas, sum(llegaron) as llegaron, sum(confirmadas) as confirmadas, sum(sin_confirmar) as sin_confirmar,
          sum(ausentes) as ausentes, sum(suspendidas) as suspendidas from meses_anteriores ${sede} group by mes) m using (mes)
      where mes >= ${desde} and mes <= ${hasta} order by mes`),
  );
}

/** Lo recaudado en las cajas anteriores entre dos días, ambos incluidos. */
export async function recaudadoAnterior(desde: string, hasta: string, sedeId?: number) {
  const [r] = await db
    .select({ v: sql<number>`coalesce(sum(${cajasAnteriores.recaudado}), 0)::float` })
    .from(cajasAnteriores)
    .where(and(gte(cajasAnteriores.fecha, desde), lte(cajasAnteriores.fecha, hasta), sedeId ? eq(cajasAnteriores.sedeId, sedeId) : undefined));
  return r.v;
}

export const listCajasAnteriores = (sedeId: number, desde: string, hasta: string) =>
  db
    .select()
    .from(cajasAnteriores)
    .where(and(eq(cajasAnteriores.sedeId, sedeId), gte(cajasAnteriores.fecha, desde), lte(cajasAnteriores.fecha, hasta)))
    .orderBy(desc(cajasAnteriores.fecha), desc(cajasAnteriores.abiertaEn));

import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtMoneda } from "./fechas";

const { movimientosSaldo, pacientes } = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function saldoDe(pacienteId: number, con: Pick<Tx, "select"> = db) {
  const [s] = await con.select({ v: sql<number>`coalesce(sum(${movimientosSaldo.monto}), 0)::float` }).from(movimientosSaldo).where(eq(movimientosSaldo.pacienteId, pacienteId));
  return Number(s.v);
}

/** Descuenta del saldo a favor dentro de la transacción del cobro. Devuelve el motivo si no alcanza. */
export async function gastarSaldo(tx: Tx, g: { pacienteId: number; monto: number; concepto: string; pagoId: number | null; usuarioId: number }) {
  await tx.select({ id: pacientes.id }).from(pacientes).where(eq(pacientes.id, g.pacienteId)).for("update"); // dos cobros a la vez no gastan el mismo saldo
  const hay = await saldoDe(g.pacienteId, tx);
  if (g.monto > hay + 0.001) return `El saldo a favor es de ${fmtMoneda(hay)} y no alcanza.`;
  await tx.insert(movimientosSaldo).values({ pacienteId: g.pacienteId, monto: (-g.monto).toFixed(2), concepto: g.concepto.slice(0, 180), pagoId: g.pagoId, usuarioId: g.usuarioId });
  return null;
}

import "server-only";
import { connection } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { filas } from "./facturacion";

const { productos, movimientosInventario, ventasProductos, usuarios } = schema;

export const TIPOS_PRODUCTO = { venta: "Venta (cosmecéuticos)", insumo: "Insumo de procedimientos" } as const;
export const TIPOS_MOVIMIENTO = { entrada: "Entrada", salida: "Salida / consumo", venta: "Venta", ajuste: "Ajuste" } as const;

/** Productos con su existencia en la sede (suma del kardex). */
export async function getProductosConStock(sedeId: number) {
  await connection();
  return db
    .select({
      p: productos,
      stock: sql<number>`coalesce((select sum(m.cantidad) from movimientos_inventario m where m.producto_id = productos.id and m.sede_id = ${sedeId}), 0)::int`,
    })
    .from(productos)
    .orderBy(productos.nombre);
}

export async function getMovimientos(sedeId: number, productoId?: number) {
  await connection();
  return db
    .select({ m: movimientosInventario, producto: productos.nombre, usuario: usuarios.nombre })
    .from(movimientosInventario)
    .innerJoin(productos, eq(movimientosInventario.productoId, productos.id))
    .leftJoin(usuarios, eq(movimientosInventario.usuarioId, usuarios.id))
    .where(and(eq(movimientosInventario.sedeId, sedeId), productoId ? eq(movimientosInventario.productoId, productoId) : undefined))
    .orderBy(desc(movimientosInventario.fecha), desc(movimientosInventario.id))
    .limit(80);
}

export async function getVentasRecientes(sedeId: number) {
  await connection();
  const filasVenta = await db
    .select({ v: ventasProductos, cerrada: sql<boolean>`exists (select 1 from cajas c where c.id = ventas_productos.caja_id and c.cerrada_en is not null)` })
    .from(ventasProductos)
    .where(eq(ventasProductos.sedeId, sedeId))
    .orderBy(desc(ventasProductos.fecha))
    .limit(15);
  return filasVenta.map((f) => ({ ...f.v, cerrada: f.cerrada }));
}

/** Lotes que vencen en los próximos 60 días y aún tienen existencias en la sede. */
export async function getPorVencer(sedeId: number) {
  await connection();
  const r = await db.execute(sql`
    select p.nombre, m.lote, m.vence_en as "venceEn", sum(m.cantidad)::int as cantidad
    from movimientos_inventario m join productos p on p.id = m.producto_id
    where m.sede_id = ${sedeId} and m.vence_en is not null and m.vence_en <= (current_date + 60)
    group by p.nombre, m.lote, m.vence_en
    having sum(m.cantidad) > 0
    order by m.vence_en
    limit 20`);
  return filas<{ nombre: string; lote: string | null; venceEn: string; cantidad: number }>(r);
}

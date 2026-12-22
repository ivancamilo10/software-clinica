"use server";

/** Inventario: catálogo de productos, entradas, consumos, ajustes y ventas de mostrador. */
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { requerirSede } from "./sede";

const { productos, movimientosInventario, ventasProductos } = schema;

const ProductoSchema = z.object({
  nombre: z.string().trim().min(2, "ponle un nombre").max(140),
  codigo: z.string().trim().max(30).optional(),
  tipo: z.enum(["venta", "insumo"]),
  precio: z.coerce.number().min(0, "precio inválido"),
  costo: z.coerce.number().min(0, "costo inválido"),
  stockMinimo: z.coerce.number().int().min(0).default(0),
});

export async function crearProducto(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("inventario");
  const parsed = ProductoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [dup] = await db.select({ id: productos.id }).from(productos).where(eq(productos.nombre, d.nombre));
  if (dup) return { error: "Ya existe un producto con ese nombre." };
  await db.insert(productos).values({
    nombre: d.nombre,
    codigo: d.codigo || null,
    tipo: d.tipo,
    precio: d.precio.toFixed(2),
    costo: d.costo.toFixed(2),
    exentoIva: fd.get("exentoIva") === "on",
    stockMinimo: d.stockMinimo,
  });
  revalidatePath("/inventario");
  return { error: null };
}

export async function alternarProducto(fd: FormData) {
  await requerir("inventario");
  await db
    .update(productos)
    .set({ activo: sql`not ${productos.activo}` })
    .where(eq(productos.id, Number(fd.get("id"))));
  revalidatePath("/inventario");
}

const MovSchema = z.object({
  productoId: z.coerce.number().int().positive("elige el producto"),
  tipo: z.enum(["entrada", "salida", "ajuste"]),
  cantidad: z.coerce.number().int().refine((n) => n !== 0, "la cantidad no puede ser 0"),
  lote: z.string().trim().max(40).optional(),
  venceEn: z.iso.date().optional().or(z.literal("").transform(() => undefined)),
  nota: z.string().trim().max(200).optional(),
});

/** Entrada (+), salida/consumo (−) o ajuste (±). El kardex no se edita: los errores se corrigen con un ajuste. */
export async function registrarMovimiento(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("inventario");
  const sede = await requerirSede();
  const parsed = MovSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  if (d.tipo !== "ajuste" && d.cantidad < 0) return { error: "Usa una cantidad positiva (el tipo define si suma o resta)." };
  const delta = d.tipo === "salida" ? -d.cantidad : d.cantidad;

  const [prod] = await db.select().from(productos).where(eq(productos.id, d.productoId));
  if (!prod) return { error: "Producto no encontrado." };
  if (delta < 0) {
    const [s] = await db
      .select({ s: sql<number>`coalesce(sum(${movimientosInventario.cantidad}), 0)::int` })
      .from(movimientosInventario)
      .where(and(eq(movimientosInventario.productoId, d.productoId), eq(movimientosInventario.sedeId, sede.id)));
    if (s.s + delta < 0) return { error: `Solo hay ${s.s} unidades en ${sede.nombre}.` };
  }
  await db.insert(movimientosInventario).values({
    productoId: d.productoId,
    sedeId: sede.id,
    tipo: d.tipo,
    cantidad: delta,
    precioUnitario: d.tipo === "entrada" ? prod.costo : null,
    lote: d.lote || null,
    venceEn: d.tipo === "entrada" ? (d.venceEn ?? null) : null,
    nota: d.nota || null,
    usuarioId: u.id,
  });
  revalidatePath("/inventario");
  return { error: null };
}

const VentaSchema = z.object({
  metodo: z.enum(["efectivo", "tarjeta", "transferencia"]),
  cliente: z.string().trim().max(120).optional(),
});

/** Venta de mostrador: aparte de la historia clínica (el cliente es texto libre) y con descuento automático del stock. */
export async function venderProductos(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("inventario");
  const sede = await requerirSede();
  const parsed = VentaSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const ids = fd.getAll("prod").map(Number);
  const cants = fd.getAll("cant").map(Number);
  const pedidas = new Map<number, number>();
  ids.forEach((id, i) => {
    const c = cants[i];
    if (id > 0 && Number.isInteger(c) && c > 0) pedidas.set(id, (pedidas.get(id) ?? 0) + c);
  });
  if (!pedidas.size) return { error: "Agrega al menos un producto con cantidad." };

  const lista = await db.select().from(productos).where(and(inArray(productos.id, [...pedidas.keys()]), eq(productos.activo, true), eq(productos.tipo, "venta")));
  if (lista.length !== pedidas.size) return { error: "Hay productos que ya no están a la venta." };

  const res = await db.transaction(async (tx): Promise<ActionState> => {
    let total = 0;
    for (const p of lista) {
      const c = pedidas.get(p.id)!;
      const [s] = await tx
        .select({ s: sql<number>`coalesce(sum(${movimientosInventario.cantidad}), 0)::int` })
        .from(movimientosInventario)
        .where(and(eq(movimientosInventario.productoId, p.id), eq(movimientosInventario.sedeId, sede.id)));
      if (s.s < c) return { error: `No alcanza ${p.nombre}: hay ${s.s} en ${sede.nombre}.` };
      total += c * Number(p.precio);
    }
    const [v] = await tx
      .insert(ventasProductos)
      .values({ sedeId: sede.id, metodo: parsed.data.metodo, total: total.toFixed(2), cliente: parsed.data.cliente || null, usuarioId: u.id })
      .returning({ id: ventasProductos.id });
    await tx.insert(movimientosInventario).values(
      lista.map((p) => ({
        productoId: p.id,
        sedeId: sede.id,
        tipo: "venta",
        cantidad: -pedidas.get(p.id)!,
        precioUnitario: p.precio,
        ventaId: v.id,
        usuarioId: u.id,
      })),
    );
    return { error: null };
  });
  if (!res.error) {
    revalidatePath("/inventario");
    revalidatePath("/ventas");
  }
  return res;
}

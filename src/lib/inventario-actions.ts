"use server";

/** Inventario: catálogo de productos, entradas, consumos, ajustes y ventas de mostrador. */
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { requerir } from "./auth";
import { puedeOperarEnSede, requerirSede } from "./sede";
import { getCajaAbierta } from "./caja";

const { productos, movimientosInventario, ventasProductos, cajas } = schema;

const refrescar = () => ["/inventario", "/ventas", "/caja"].forEach((r) => revalidatePath(r));

const ProductoSchema = z.object({
  nombre: z.string().trim().min(2, "ponle un nombre").max(140),
  codigo: z.string().trim().max(30).optional(),
  categoria: z.string().trim().max(60).optional(),
  ivaPorcentaje: z.coerce.number().int().refine((n) => [0, 5, 19].includes(n), "el IVA es 0, 5 o 19 %").default(0),
  tipo: z.enum(["venta", "insumo"]),
  precio: z.coerce.number().min(0, "precio inválido"),
  costo: z.coerce.number().min(0, "costo inválido"),
  stockMinimo: z.coerce.number().int().min(0).default(0),
  foto: z.string().max(400_000, "la foto pesa demasiado").startsWith("data:image/jpeg;base64,", "foto inválida").optional(),
  cantidadInicial: z.coerce.number().int("cantidad inválida").min(0, "cantidad inválida").max(100_000).default(0),
});

export async function crearProducto(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("inventario");
  const sede = await requerirSede();
  const parsed = ProductoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const [dup] = await db.select({ id: productos.id }).from(productos).where(eq(productos.nombre, d.nombre));
  if (dup) return { error: "Ya existe un producto con ese nombre." };
  // El producto queda listo para vender: se crea junto con las unidades que ya hay en el estante.
  await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(productos)
      .values({
        nombre: d.nombre,
        codigo: d.codigo || null,
        tipo: d.tipo,
        precio: d.precio.toFixed(2),
        costo: d.costo.toFixed(2),
        exentoIva: d.ivaPorcentaje === 0,
        ivaPorcentaje: d.ivaPorcentaje || 19,
        categoria: d.categoria || null,
        stockMinimo: d.stockMinimo,
        foto: d.foto ?? null,
      })
      .returning({ id: productos.id });
    if (d.cantidadInicial)
      await tx.insert(movimientosInventario).values({ productoId: p.id, sedeId: sede.id, tipo: "entrada", cantidad: d.cantidadInicial, precioUnitario: d.costo.toFixed(2), nota: "Existencia inicial", usuarioId: u.id });
  });
  refrescar();
  return { error: null };
}

export async function editarProducto(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("inventario");
  const parsed = ProductoSchema.omit({ tipo: true, cantidadInicial: true }).safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const id = Number(fd.get("id"));
  const [dup] = await db.select({ id: productos.id }).from(productos).where(eq(productos.nombre, d.nombre));
  if (dup && dup.id !== id) return { error: "Ya existe un producto con ese nombre." };
  await db.update(productos).set({ nombre: d.nombre, codigo: d.codigo || null, categoria: d.categoria || null, exentoIva: d.ivaPorcentaje === 0, ivaPorcentaje: d.ivaPorcentaje || 19, precio: d.precio.toFixed(2), costo: d.costo.toFixed(2), stockMinimo: d.stockMinimo, ...(d.foto && { foto: d.foto }) }).where(eq(productos.id, id));
  refrescar();
  return { error: null };
}

export async function alternarProducto(fd: FormData) {
  await requerir("inventario");
  await db
    .update(productos)
    .set({ activo: sql`not ${productos.activo}` })
    .where(eq(productos.id, Number(fd.get("id"))));
  refrescar();
}

const MovSchema = z.object({
  productoId: z.coerce.number().int().positive("elige el producto"),
  tipo: z.enum(["entrada", "salida", "ajuste", "baja"]),
  turnoId: z.coerce.number().int().positive().optional(), // consumo ligado a una atención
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
  const delta = d.tipo === "salida" || d.tipo === "baja" ? -d.cantidad : d.cantidad;
  if (d.tipo === "baja" && !d.nota) return { error: "Escribe el motivo de la baja (vencido, roto, pérdida…)." };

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
    turnoId: d.turnoId ?? null,
    usuarioId: u.id,
  });
  refrescar();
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

  const abierta = await getCajaAbierta(sede.id);
  if (parsed.data.metodo === "efectivo" && !abierta) return { error: "Para recibir efectivo, primero abre la caja." };

  const res = await db.transaction(async (tx): Promise<ActionState> => {
    let total = 0;
    // Bloquea los productos mientras se vende: dos ventas a la vez no pueden gastar la misma última unidad.
    await tx.select({ id: productos.id }).from(productos).where(inArray(productos.id, [...pedidas.keys()])).orderBy(productos.id).for("update");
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
      .values({ sedeId: sede.id, metodo: parsed.data.metodo, total: total.toFixed(2), cliente: parsed.data.cliente || null, usuarioId: u.id, cajaId: abierta?.c.id ?? null })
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
  if (!res.error) refrescar();
  return res;
}

/** Anula (no borra) una venta y devuelve las unidades. Si su caja ya se cerró, no se toca: el arqueo quedó firmado. */
export async function anularVenta(fd: FormData) {
  const u = await requerir("inventario");
  const [f] = await db
    .select({ v: ventasProductos, cerrada: cajas.cerradaEn })
    .from(ventasProductos)
    .leftJoin(cajas, eq(ventasProductos.cajaId, cajas.id))
    .where(eq(ventasProductos.id, Number(fd.get("id"))));
  if (!f || f.v.anulada || f.cerrada || !(await puedeOperarEnSede(f.v.sedeId))) return;
  await db.transaction(async (tx) => {
    const [hecha] = await tx.update(ventasProductos).set({ anulada: true }).where(and(eq(ventasProductos.id, f.v.id), eq(ventasProductos.anulada, false))).returning({ id: ventasProductos.id });
    if (!hecha) return;
    const lineas = await tx.select().from(movimientosInventario).where(and(eq(movimientosInventario.ventaId, f.v.id), eq(movimientosInventario.tipo, "venta")));
    await tx.insert(movimientosInventario).values(lineas.map((l) => ({ productoId: l.productoId, sedeId: l.sedeId, tipo: "ajuste", cantidad: -l.cantidad, ventaId: f.v.id, nota: "Venta anulada", usuarioId: u.id })));
  });
  refrescar();
}

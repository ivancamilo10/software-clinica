"use server";

/** Presupuestos de tratamiento: armar, presentar, aceptar y cobrar por abonos. */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { formToObject, primerError, type ActionState } from "./action-state";
import { gastarSaldo } from "./saldo";
import { requerir } from "./auth";
import { requerirSede } from "./sede";
import { getCajaAbierta } from "./caja";
import { getPresupuesto } from "./presupuestos";

const { presupuestos, presupuestoItems } = schema;

const CabeceraSchema = z.object({
  pacienteId: z.coerce.number().int().positive("elige el paciente"),
  profesionalId: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  titulo: z.string().trim().min(3, "ponle un título al presupuesto").max(120),
  descuento: z.coerce.number().min(0, "descuento inválido").default(0),
  venceEn: z.iso.date().optional().or(z.literal("").transform(() => undefined)),
  notas: z.string().trim().max(1000).optional(),
});

export async function crearPresupuesto(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("presupuestos");
  const parsed = CabeceraSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;

  const desc = fd.getAll("item_desc").map((x) => String(x).trim());
  const cant = fd.getAll("item_cant").map((x) => Number(x));
  const precio = fd.getAll("item_precio").map((x) => Number(x));
  const servicio = fd.getAll("item_servicio").map((x) => Number(x) || null);
  const items = desc
    .map((descripcion, i) => ({ descripcion, cantidad: cant[i], precio: precio[i], servicioId: servicio[i] ?? null }))
    .filter((i) => i.descripcion);
  if (!items.length) return { error: "Agrega al menos un tratamiento o producto." };
  if (items.length > 30) return { error: "Máximo 30 líneas por presupuesto." };
  if (items.some((i) => !Number.isInteger(i.cantidad) || i.cantidad < 1 || i.cantidad > 999 || !(i.precio >= 0) || i.descripcion.length > 200))
    return { error: "Revisa las cantidades y los precios de cada línea." };
  const subtotal = items.reduce((a, i) => a + i.cantidad * i.precio, 0);
  if (d.descuento > subtotal) return { error: "El descuento no puede superar el total." };

  const id = await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(presupuestos)
      .values({
        pacienteId: d.pacienteId,
        profesionalId: d.profesionalId,
        titulo: d.titulo,
        descuento: d.descuento.toFixed(2),
        venceEn: d.venceEn,
        notas: d.notas || null,
        creadoPor: u.id,
      })
      .returning({ id: presupuestos.id });
    await tx.insert(presupuestoItems).values(
      items.map((i) => ({ presupuestoId: p.id, descripcion: i.descripcion, cantidad: i.cantidad, precioUnitario: i.precio.toFixed(2), servicioId: i.servicioId })),
    );
    return p.id;
  });
  revalidatePath(`/pacientes/${d.pacienteId}`);
  redirect(`/presupuestos/${id}`);
}

const TRANSICIONES: Record<string, string[]> = {
  borrador: ["enviado", "aceptado", "anulado"],
  enviado: ["aceptado", "rechazado", "anulado"],
  aceptado: ["anulado"],
  rechazado: ["enviado"],
  anulado: [],
};

export async function cambiarEstadoPresupuesto(_: ActionState, fd: FormData): Promise<ActionState> {
  await requerir("presupuestos");
  const id = Number(fd.get("id"));
  const nuevo = String(fd.get("estado"));
  const p = await getPresupuesto(id);
  if (!p) return { error: "Presupuesto no encontrado." };
  if (!TRANSICIONES[p.p.estado]?.includes(nuevo)) return { error: "Ese cambio de estado no es válido." };
  if (nuevo === "anulado" && p.abonado > 0) return { error: "Ya tiene abonos: devuelve el dinero desde Caja antes de anularlo." };
  await db
    .update(presupuestos)
    .set({ estado: nuevo, aceptadoEn: nuevo === "aceptado" ? sql`now()` : null })
    .where(eq(presupuestos.id, id));
  revalidatePath(`/presupuestos/${id}`);
  revalidatePath("/presupuestos");
  return { error: null };
}

const AbonoSchema = z.object({
  id: z.coerce.number().int().positive(),
  monto: z.coerce.number().positive("monto inválido"),
  metodo: z.enum(["efectivo", "tarjeta", "transferencia", "saldo"]),
});

/** Cobra un abono (o el saldo completo): el pago entra a la caja de la sede y queda ligado al presupuesto. */
export async function cobrarPresupuesto(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requerir("caja");
  const sede = await requerirSede();
  const parsed = AbonoSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: primerError(parsed.error) };
  const d = parsed.data;
  const p = await getPresupuesto(d.id);
  if (!p) return { error: "Presupuesto no encontrado." };
  if (p.p.estado !== "aceptado") return { error: "El presupuesto debe estar aceptado para cobrarlo." };
  if (d.monto > p.saldo + 0.001) return { error: `El abono supera el saldo pendiente.` };
  const abierta = await getCajaAbierta(sede.id);
  if (d.metodo === "efectivo" && !abierta) return { error: "Para recibir efectivo, primero abre la caja." };

  const sinSaldo = await db.transaction(async (tx) => {
    if (d.metodo === "saldo") {
      const e = await gastarSaldo(tx, { pacienteId: p.pacienteId, monto: d.monto, concepto: `Presupuesto #${p.p.id}: ${p.p.titulo}`, pagoId: null, usuarioId: u.id });
      if (e) return e;
    }
    await tx.execute(sql`
      with pago as (
        insert into pagos (paciente_id, sede_id, concepto, monto, metodo, estado, caja_id)
        values (${p.pacienteId}, ${sede.id}, ${`Presupuesto #${p.p.id}: ${p.p.titulo}`.slice(0, 160)}, ${d.monto.toFixed(2)}, ${d.metodo}, 'pagado', ${d.metodo === "saldo" ? null : (abierta?.c.id ?? null)})
        returning id
      )
      insert into presupuesto_abonos (presupuesto_id, pago_id) select ${p.p.id}, id from pago returning id`);
    return null;
  });
  if (sinSaldo) return { error: sinSaldo };
  revalidatePath(`/pacientes/${p.pacienteId}`, "layout");
  revalidatePath(`/presupuestos/${d.id}`);
  revalidatePath("/caja");
  return { error: null };
}


import "server-only";
import { connection } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hoyISO } from "./fechas";

const { presupuestos, presupuestoItems, presupuestoAbonos, pacientes, pagos, profesionales, usuarios } = schema;

export const ESTADOS_PRESUPUESTO = {
  borrador: { label: "Borrador", cls: "bg-stone-100 text-stone-700" },
  enviado: { label: "Presentado", cls: "bg-amber-50 text-amber-700" },
  aceptado: { label: "Aceptado", cls: "bg-emerald-50 text-emerald-700" },
  rechazado: { label: "Rechazado", cls: "bg-rose-50 text-danger" },
  anulado: { label: "Anulado", cls: "bg-stone-100 text-stone-500" },
} as const;
export type EstadoPresupuesto = keyof typeof ESTADOS_PRESUPUESTO;

const nombre = sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}`;
const subtotalSql = sql<string>`coalesce((select sum(i.cantidad * i.precio_unitario) from presupuesto_items i where i.presupuesto_id = presupuestos.id), 0)`;
const abonadoSql = sql<string>`coalesce((select sum(pg.monto) from presupuesto_abonos a join pagos pg on pg.id = a.pago_id where a.presupuesto_id = presupuestos.id and pg.estado = 'pagado'), 0)`;

export const totalDe = (subtotal: string | number, descuento: string | number) => Math.max(0, Number(subtotal) - Number(descuento));

export async function listPresupuestos(opts: { pacienteId?: number; estado?: string } = {}) {
  await connection();
  const filas = await db
    .select({
      p: presupuestos,
      paciente: nombre,
      documento: pacientes.documento,
      subtotal: subtotalSql,
      abonado: abonadoSql,
    })
    .from(presupuestos)
    .innerJoin(pacientes, eq(presupuestos.pacienteId, pacientes.id))
    .where(
      opts.pacienteId
        ? eq(presupuestos.pacienteId, opts.pacienteId)
        : opts.estado
          ? eq(presupuestos.estado, opts.estado)
          : undefined,
    )
    .orderBy(desc(presupuestos.creadoEn))
    .limit(200);
  return filas.map((f) => ({ ...f, total: totalDe(f.subtotal, f.p.descuento), vencido: !!f.p.venceEn && f.p.venceEn < hoyISO() && (f.p.estado === "enviado" || f.p.estado === "borrador") }));
}

export async function getPresupuesto(id: number) {
  await connection();
  const [r] = await db
    .select({
      p: presupuestos,
      paciente: nombre,
      pacienteId: pacientes.id,
      documento: pacientes.documento,
      tipoDocumento: pacientes.tipoDocumento,
      profesional: profesionales.nombre,
      creador: usuarios.nombre,
    })
    .from(presupuestos)
    .innerJoin(pacientes, eq(presupuestos.pacienteId, pacientes.id))
    .leftJoin(profesionales, eq(presupuestos.profesionalId, profesionales.id))
    .leftJoin(usuarios, eq(presupuestos.creadoPor, usuarios.id))
    .where(eq(presupuestos.id, id));
  if (!r) return null;
  const [items, abonos] = await Promise.all([
    db.select().from(presupuestoItems).where(eq(presupuestoItems.presupuestoId, id)).orderBy(presupuestoItems.id),
    db
      .select({ pago: pagos })
      .from(presupuestoAbonos)
      .innerJoin(pagos, eq(presupuestoAbonos.pagoId, pagos.id))
      .where(eq(presupuestoAbonos.presupuestoId, id))
      .orderBy(pagos.fecha),
  ]);
  const subtotal = items.reduce((a, i) => a + i.cantidad * Number(i.precioUnitario), 0);
  const total = totalDe(subtotal, r.p.descuento);
  const abonado = abonos.filter((a) => a.pago.estado === "pagado").reduce((a, x) => a + Number(x.pago.monto), 0);
  return { ...r, items, abonos: abonos.map((a) => a.pago), subtotal, total, abonado, saldo: Math.max(0, total - abonado) };
}

export async function serviciosParaPresupuesto() {
  await connection();
  return db
    .select({ id: schema.servicios.id, codigo: schema.servicios.codigo, nombre: schema.servicios.nombre })
    .from(schema.servicios)
    .where(eq(schema.servicios.activo, true))
    .orderBy(schema.servicios.nombre);
}

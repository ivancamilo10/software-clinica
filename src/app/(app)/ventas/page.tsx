import type { Metadata } from "next";
import Link from "next/link";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { getProductosConStock, getVentasRecientes } from "@/lib/inventario";
import { venderProductos } from "@/lib/inventario-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { fmtFechaHora, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Vender productos" };

/** Venta de mostrador: negocio aparte de las consultas y sin relación con la historia clínica. */
export default async function VentasPage() {
  await requerir("inventario");
  const sede = await requerirSede();
  const [lista, ventas] = await Promise.all([getProductosConStock(sede.id), getVentasRecientes(sede.id)]);
  const enVenta = lista.filter((x) => x.p.activo && x.p.tipo === "venta" && x.stock > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Vender productos" subtitle="Aparte de las consultas y procedimientos: aquí solo se registran los productos que se entregan." />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
        <ActionForm action={venderProductos} className="card space-y-4 p-5">
          {enVenta.length === 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
              No hay productos con existencias. <Link href="/inventario" className="font-semibold underline">Regístralos en el inventario</Link>.
            </p>
          )}
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_88px] gap-3">
              <select name="prod" className="input" defaultValue="" aria-label={`Producto ${i + 1}`}>
                <option value="">{i === 0 ? "Elige un producto…" : "Otro producto (opcional)"}</option>
                {enVenta.map((x) => (
                  <option key={x.p.id} value={x.p.id}>
                    {x.p.nombre} ({x.stock}) · {fmtMoneda(x.p.precio)}
                  </option>
                ))}
              </select>
              <input name="cant" type="number" min={1} defaultValue={1} className="input" aria-label={`Cantidad ${i + 1}`} />
            </div>
          ))}
          <Field label="Cliente (opcional)">
            <input name="cliente" className="input" maxLength={120} />
          </Field>
          <Field label="Método de pago">
            <select name="metodo" className="input" defaultValue="efectivo">
              <option value="efectivo">Efectivo</option>
              <option value="tarjeta">Tarjeta</option>
              <option value="transferencia">Transferencia</option>
            </select>
          </Field>
          <SubmitButton>Registrar venta</SubmitButton>
        </ActionForm>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">Últimas ventas</h2>
            <a href={`/exportar/ventas-productos?mes=${hoyISO().slice(0, 7)}`} className="btn-accion">Descargar Excel del mes</a>
          </div>
          <div className="card p-2">
            {ventas.length === 0 && <Empty>Las ventas que registres aparecen aquí.</Empty>}
            {ventas.map((v) => (
              <div key={v.id} className="fila grid-cols-[minmax(0,1fr)_auto]">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{v.cliente ?? "Mostrador"}</span>
                  <span className="block text-xs text-muted">{fmtFechaHora(v.fecha)} · {v.metodo}</span>
                </span>
                <span className="text-base font-bold tabular-nums">{fmtMoneda(v.total)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
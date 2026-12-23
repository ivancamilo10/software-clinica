import type { Metadata } from "next";
import Link from "next/link";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { requerirSede } from "@/lib/sede";
import { getCajaAbierta } from "@/lib/caja";
import { getProductosConStock, getVentasRecientes } from "@/lib/inventario";
import { anularVenta } from "@/lib/inventario-actions";
import { PuntoDeVenta } from "@/components/punto-de-venta";
import { Empty, PageHeader } from "@/components/ui";
import { fmtFechaHora, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Vender productos" };

/** Venta de mostrador: aparte de las consultas y de la historia clínica, pero en la misma caja. */
export default async function VentasPage() {
  const u = await requerir("inventario");
  const verIngresos = puede(u.rol, "verIngresos");
  const sede = await requerirSede();
  const [lista, ventas, abierta] = await Promise.all([getProductosConStock(sede.id), getVentasRecientes(sede.id).then((v) => (verIngresos ? v : v.filter((x) => hoyISO(x.fecha) === hoyISO()))), getCajaAbierta(sede.id)]);
  const enVenta = lista.filter((x) => x.p.activo && x.p.tipo === "venta" && x.stock > 0).map((x) => ({ id: x.p.id, nombre: x.p.nombre, precio: Number(x.p.precio), stock: x.stock, foto: x.p.foto }));

  return (
    <div className="space-y-6">
      <PageHeader title="Vender productos" subtitle="La venta descuenta el inventario y entra a la caja del día." />
      {enVenta.length === 0 ? (
        <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
          <p className="text-sm font-medium">Todavía no hay productos con unidades para vender.</p>
          <Link href="/inventario" className="btn-primary">Agregar producto</Link>
        </div>
      ) : (
        <PuntoDeVenta productos={enVenta} cajaAbierta={!!abierta} />
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Últimas ventas</h2>
          {verIngresos && <a href={`/exportar/ventas-productos?mes=${hoyISO().slice(0, 7)}`} className="btn-accion">Descargar Excel del mes</a>}
        </div>
        <div className="card p-2">
          {ventas.length === 0 && <Empty>Las ventas que registres aparecen aquí.</Empty>}
          {ventas.map((v) => (
            <div key={v.id} className={`fila grid-cols-[minmax(0,1fr)_auto_auto] ${v.anulada ? "opacity-50" : ""}`}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{v.cliente ?? "Mostrador"}</span>
                <span className="block text-xs text-muted">
                  {fmtFechaHora(v.fecha)} · {v.metodo}
                  {v.anulada && " · anulada"}
                </span>
              </span>
              <span className={`text-base font-bold tabular-nums ${v.anulada ? "line-through" : ""}`}>{fmtMoneda(v.total)}</span>
              {!v.anulada && !v.cerrada ? (
                <form action={anularVenta}>
                  <input type="hidden" name="id" value={v.id} />
                  <button className="btn-accion">Anular</button>
                </form>
              ) : (
                <span />
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { getMovimientos, getPorVencer, getProductosConStock, getVentasRecientes, TIPOS_MOVIMIENTO, TIPOS_PRODUCTO } from "@/lib/inventario";
import { alternarProducto, crearProducto, registrarMovimiento, venderProductos } from "@/lib/inventario-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { fmtDiaISO, fmtFechaHora, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Inventario y ventas" };

export default async function InventarioPage() {
  await requerir("inventario");
  const sede = await requerirSede();
  const [lista, movs, ventas, porVencer] = await Promise.all([getProductosConStock(sede.id), getMovimientos(sede.id), getVentasRecientes(sede.id), getPorVencer(sede.id)]);
  const activos = lista.filter((x) => x.p.activo);
  const enVenta = activos.filter((x) => x.p.tipo === "venta" && x.stock > 0);
  const bajos = activos.filter((x) => x.stock <= x.p.stockMinimo);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-8">
        <PageHeader
          title="Inventario y ventas"
          subtitle={`Existencias de ${sede.nombre}. Las ventas de mostrador no se enlazan a la historia clínica; los productos exentos de IVA se marcan en su ficha.`}
        />

        <p className="text-xs text-muted">
          Excel del mes:{" "}
          <a href={`/exportar/inventario?mes=${hoyISO().slice(0, 7)}`} className="font-semibold text-brand hover:underline">movimientos</a> ·{" "}
          <a href={`/exportar/ventas-productos?mes=${hoyISO().slice(0, 7)}`} className="font-semibold text-brand hover:underline">ventas</a>
        </p>

        {(bajos.length > 0 || porVencer.length > 0) && (
          <section className="grid gap-4 md:grid-cols-2">
            {bajos.length > 0 && (
              <div className="card space-y-1 border-amber-200 bg-amber-50/60 p-4 text-sm">
                <h2 className="section-title">Stock bajo</h2>
                {bajos.map((x) => (
                  <p key={x.p.id}>
                    {x.p.nombre}: <b>{x.stock}</b> (mínimo {x.p.stockMinimo})
                  </p>
                ))}
              </div>
            )}
            {porVencer.length > 0 && (
              <div className="card space-y-1 border-rose-200 bg-rose-50/60 p-4 text-sm">
                <h2 className="section-title">Por vencer (60 días)</h2>
                {porVencer.map((x, i) => (
                  <p key={i}>
                    {x.nombre} · lote {x.lote ?? "—"}: <b>{x.cantidad}</b> vence {fmtDiaISO(x.venceEn)}
                  </p>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="space-y-4">
          <h2 className="section-title">Productos ({lista.length})</h2>
          <div className="card p-2">
            {lista.length === 0 && <Empty>Aún no hay productos. Crea el primero a la derecha.</Empty>}
            {lista.map(({ p, stock }) => (
              <div key={p.id} className={`fila md:grid-cols-[2fr_1fr_1fr_1fr_auto] ${p.activo ? "" : "opacity-50"}`}>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{p.nombre}</span>
                  <span className="block text-xs text-muted">
                    {TIPOS_PRODUCTO[p.tipo as keyof typeof TIPOS_PRODUCTO]}
                    {p.codigo && ` · ${p.codigo}`} · {p.exentoIva ? "Exento de IVA" : "Con IVA"}
                  </span>
                </span>
                <span className="text-sm tabular-nums">{p.tipo === "venta" ? fmtMoneda(p.precio) : "—"}</span>
                <span className="text-xs text-muted tabular-nums">Costo {fmtMoneda(p.costo)}</span>
                <span className={`text-sm font-bold tabular-nums ${stock <= p.stockMinimo ? "text-danger" : ""}`}>{stock} und.</span>
                <form action={alternarProducto}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn-accion">{p.activo ? "Retirar" : "Activar"}</button>
                </form>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Últimos movimientos</h2>
          <div className="card p-2">
            {movs.length === 0 && <Empty>Sin movimientos.</Empty>}
            {movs.map(({ m, producto, usuario }) => (
              <div key={m.id} className="fila md:grid-cols-[1.6fr_1fr_90px_1.4fr]">
                <span className="truncate text-sm font-semibold">{producto}</span>
                <span className="text-xs text-muted">
                  {TIPOS_MOVIMIENTO[m.tipo as keyof typeof TIPOS_MOVIMIENTO]} · {fmtFechaHora(m.fecha)}
                </span>
                <span className={`text-sm font-bold tabular-nums ${m.cantidad < 0 ? "text-danger" : "text-emerald-700"}`}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</span>
                <span className="truncate text-xs text-muted">{[m.lote && `Lote ${m.lote}`, m.nota, usuario].filter(Boolean).join(" · ")}</span>
              </div>
            ))}
          </div>
        </section>

        {ventas.length > 0 && (
          <section className="space-y-4">
            <h2 className="section-title">Ventas recientes</h2>
            <div className="card p-2">
              {ventas.map((v) => (
                <div key={v.id} className="fila md:grid-cols-[1fr_1fr_auto]">
                  <span className="text-xs text-muted">{fmtFechaHora(v.fecha)}</span>
                  <span className="truncate text-sm">{v.cliente ?? "Mostrador"} · {v.metodo}</span>
                  <span className="text-sm font-bold tabular-nums">{fmtMoneda(v.total)}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <aside className="space-y-6 xl:pt-10">
        <section className="space-y-4">
          <h2 className="section-title">Vender productos</h2>
          <ActionForm action={venderProductos} className="card space-y-3 p-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="grid grid-cols-[1fr_70px] gap-2">
                <select name="prod" className="input" defaultValue="" aria-label={`Producto ${i + 1}`}>
                  <option value="">Producto…</option>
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
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Entrada, consumo o ajuste</h2>
          <ActionForm action={registrarMovimiento} className="card space-y-3 p-4">
            <Field label="Producto">
              <select name="productoId" className="input" required defaultValue="">
                <option value="" disabled>
                  Elige…
                </option>
                {activos.map((x) => (
                  <option key={x.p.id} value={x.p.id}>
                    {x.p.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Tipo">
                <select name="tipo" className="input" defaultValue="entrada">
                  <option value="entrada">Entrada (compra)</option>
                  <option value="salida">Consumo en procedimiento</option>
                  <option value="ajuste">Ajuste (+/−)</option>
                </select>
              </Field>
              <Field label="Cantidad">
                <input name="cantidad" type="number" className="input" required />
              </Field>
              <Field label="Lote">
                <input name="lote" className="input" maxLength={40} />
              </Field>
              <Field label="Vence (entradas)">
                <input name="venceEn" type="date" className="input" />
              </Field>
            </div>
            <Field label="Nota">
              <input name="nota" className="input" maxLength={200} placeholder="Ej. Toxina para paciente en consulta" />
            </Field>
            <SubmitButton>Registrar movimiento</SubmitButton>
          </ActionForm>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Nuevo producto</h2>
          <ActionForm action={crearProducto} className="card space-y-3 p-4">
            <Field label="Nombre">
              <input name="nombre" className="input" required placeholder="Ej. Protector solar 50+" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Tipo">
                <select name="tipo" className="input" defaultValue="venta">
                  <option value="venta">Venta</option>
                  <option value="insumo">Insumo</option>
                </select>
              </Field>
              <Field label="Código">
                <input name="codigo" className="input" maxLength={30} />
              </Field>
              <Field label="Precio de venta">
                <input name="precio" type="number" min={0} step={500} defaultValue={0} className="input" />
              </Field>
              <Field label="Costo">
                <input name="costo" type="number" min={0} step={500} defaultValue={0} className="input" />
              </Field>
              <Field label="Stock mínimo">
                <input name="stockMinimo" type="number" min={0} defaultValue={0} className="input" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="exentoIva" defaultChecked /> Exento de IVA
            </label>
            <SubmitButton>Crear producto</SubmitButton>
          </ActionForm>
        </section>
      </aside>
    </div>
  );
}

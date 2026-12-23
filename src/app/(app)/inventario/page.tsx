import type { Metadata } from "next";
import Link from "next/link";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { getMovimientos, getPorVencer, getProductosConStock, TIPOS_MOVIMIENTO, TIPOS_PRODUCTO } from "@/lib/inventario";
import { alternarProducto, crearProducto, editarProducto, registrarMovimiento } from "@/lib/inventario-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { FotoProducto } from "@/components/foto-producto";
import { Desplegable } from "@/components/ui/desplegable";
import { fmtDiaISO, fmtFechaHora, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Productos" };

export default async function InventarioPage() {
  await requerir("inventario");
  const sede = await requerirSede();
  const [lista, movs, porVencer] = await Promise.all([getProductosConStock(sede.id), getMovimientos(sede.id), getPorVencer(sede.id)]);
  const activos = lista.filter((x) => x.p.activo);
  const bajos = activos.filter((x) => x.stock <= x.p.stockMinimo);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-8">
        <PageHeader
          title="Productos"
          subtitle={`Existencias de ${sede.nombre}. Agrega, repón y cambia precios. Para cobrar usa «Vender productos».`}
        />

        <Desplegable titulo="Agregar producto">
          <ActionForm action={crearProducto} limpiar className="card space-y-3 p-4">
            <FotoProducto />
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
              <Field label="SKU o código">
                <input name="codigo" className="input" maxLength={30} />
              </Field>
              <Field label="Categoría">
                <input name="categoria" className="input" maxLength={60} placeholder="Ej. Protección solar" />
              </Field>
              <Field label="IVA incluido en el precio">
                <select name="ivaPorcentaje" className="input" defaultValue={0}>
                  <option value={0}>Sin IVA</option>
                  <option value={5}>5 %</option>
                  <option value={19}>19 %</option>
                </select>
              </Field>
              <Field label="Precio de venta">
                <input name="precio" type="number" min={0} step={500} defaultValue={0} className="input" />
              </Field>
              <Field label="Costo">
                <input name="costo" type="number" min={0} step={500} defaultValue={0} className="input" />
              </Field>
              <Field label="Unidades que tienes hoy">
                <input name="cantidadInicial" type="number" min={0} defaultValue={0} className="input" />
              </Field>
              <Field label="Avisar cuando queden">
                <input name="stockMinimo" type="number" min={0} defaultValue={0} className="input" />
              </Field>
            </div>
            <SubmitButton>Guardar producto</SubmitButton>
          </ActionForm>
        </Desplegable>

        <p className="text-xs text-muted">
          Excel del mes:{" "}
          <a href={`/exportar/inventario?mes=${hoyISO().slice(0, 7)}`} className="font-semibold text-brand hover:underline">movimientos</a>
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
            {lista.length === 0 && <Empty>Aún no hay productos. Usa «Agregar producto».</Empty>}
            {lista.map(({ p, stock }) => (
              <div key={p.id} className={`border-b border-line/60 px-4 py-4 last:border-0 ${p.activo ? "" : "opacity-50"}`}>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  {p.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.foto} alt="" className="size-16 rounded-lg object-cover" />
                  ) : null}
                  <span className="min-w-48 flex-1">
                    <span className="block text-[15px] font-semibold">{p.nombre}</span>
                    <span className="block text-xs text-muted">
                      {TIPOS_PRODUCTO[p.tipo as keyof typeof TIPOS_PRODUCTO]}
                      {p.categoria && `, ${p.categoria}`}
                      {p.codigo && `, SKU ${p.codigo}`}, {p.exentoIva ? "sin IVA" : `IVA ${p.ivaPorcentaje} % incluido`}
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{p.tipo === "venta" ? fmtMoneda(p.precio) : "Insumo"}</span>
                  <span className={`text-sm font-bold tabular-nums ${stock <= p.stockMinimo ? "text-danger" : ""}`}>{stock} und.</span>
                </div>
                <div className="mt-3 flex flex-wrap items-start gap-2">
                  <details className="open:w-full">
                    <summary className="btn-accion w-fit list-none">Agregar unidades</summary>
                    <ActionForm action={registrarMovimiento} limpiar className="mt-3 grid items-end gap-3 sm:grid-cols-[120px_1fr_1fr_auto]">
                      <input type="hidden" name="productoId" value={p.id} />
                      <input type="hidden" name="tipo" value="entrada" />
                      <Field label="Cuántas llegaron">
                        <input name="cantidad" type="number" min={1} className="input" required />
                      </Field>
                      <Field label="Lote (opcional)">
                        <input name="lote" className="input" maxLength={40} />
                      </Field>
                      <Field label="Vence (opcional)">
                        <input name="venceEn" type="date" className="input" />
                      </Field>
                      <SubmitButton>Sumar</SubmitButton>
                    </ActionForm>
                  </details>
                  <Link href={`/inventario/${p.id}`} className="btn-accion">
                    Kardex
                  </Link>
                  <details className="open:w-full">
                    <summary className="btn-accion w-fit list-none">Editar</summary>
                    <ActionForm action={editarProducto} className="mt-3 grid items-end gap-3 sm:grid-cols-2">
                      <input type="hidden" name="id" value={p.id} />
                      <div className="sm:col-span-2">
                        <FotoProducto actual={p.foto} />
                      </div>
                      <Field label="Nombre">
                        <input name="nombre" className="input" defaultValue={p.nombre} required />
                      </Field>
                      <Field label="SKU o código">
                        <input name="codigo" className="input" defaultValue={p.codigo ?? ""} maxLength={30} />
                      </Field>
                      <Field label="Categoría">
                        <input name="categoria" className="input" defaultValue={p.categoria ?? ""} maxLength={60} />
                      </Field>
                      <Field label="IVA incluido en el precio">
                        <select name="ivaPorcentaje" className="input" defaultValue={p.exentoIva ? 0 : p.ivaPorcentaje}>
                          <option value={0}>Sin IVA</option>
                          <option value={5}>5 %</option>
                          <option value={19}>19 %</option>
                        </select>
                      </Field>
                      <Field label="Precio de venta">
                        <input name="precio" type="number" min={0} defaultValue={Number(p.precio)} className="input" />
                      </Field>
                      <Field label="Costo">
                        <input name="costo" type="number" min={0} defaultValue={Number(p.costo)} className="input" />
                      </Field>
                      <Field label="Avisar cuando queden">
                        <input name="stockMinimo" type="number" min={0} defaultValue={p.stockMinimo} className="input" />
                      </Field>
                      <SubmitButton>Guardar cambios</SubmitButton>
                    </ActionForm>
                  </details>
                  <form action={alternarProducto}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn-accion">{p.activo ? "Retirar" : "Activar"}</button>
                  </form>
                </div>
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
      </div>

      <aside className="space-y-6 xl:pt-10">
        <section className="space-y-4">
          <h2 className="section-title">Consumo o ajuste</h2>
          <ActionForm action={registrarMovimiento} limpiar className="card space-y-3 p-4">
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
                <select name="tipo" className="input" defaultValue="salida">
                  <option value="entrada">Entrada (compra)</option>
                  <option value="salida">Consumo en procedimiento</option>
                  <option value="ajuste">Ajuste de conteo (+/−)</option>
                  <option value="baja">Baja (vencido, dañado, perdido)</option>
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

        
      </aside>
    </div>
  );
}

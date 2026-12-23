"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Banknote, CreditCard, Landmark, Minus, Package, Plus, Search } from "@/components/iconos";
import { venderProductos } from "@/lib/inventario-actions";
import { fmtMoneda } from "@/lib/fechas";

type Producto = { id: number; nombre: string; precio: number; stock: number; foto: string | null };

const METODOS = [
  { v: "efectivo", l: "Efectivo", icono: Banknote },
  { v: "tarjeta", l: "Tarjeta", icono: CreditCard },
  { v: "transferencia", l: "Transferencia", icono: Landmark },
] as const;

/** Venta en tres toques: elegir productos, ver el total, cobrar. */
export function PuntoDeVenta({ productos, cajaAbierta }: { productos: Producto[]; cajaAbierta: boolean }) {
  const [carrito, setCarrito] = useState<Record<number, number>>({});
  const [buscar, setBuscar] = useState("");
  const [metodo, setMetodo] = useState<string>(cajaAbierta ? "efectivo" : "tarjeta");
  const [cliente, setCliente] = useState("");
  const [aviso, setAviso] = useState<string>();
  const [estado, enviar, enviando] = useActionState(venderProductos, { error: null });
  const inicial = useRef(estado);
  const cobrado = useRef(0);

  useEffect(() => {
    if (estado === inicial.current || estado.error) return;
    const t = setTimeout(() => {
      setCarrito({});
      setCliente("");
      setAviso(`Venta registrada por ${fmtMoneda(cobrado.current)}.`);
    }, 0);
    return () => clearTimeout(t);
  }, [estado]);

  const cambiar = (p: Producto, delta: number) => {
    setAviso(undefined);
    setCarrito((c) => {
      const n = Math.min(p.stock, Math.max(0, (c[p.id] ?? 0) + delta));
      const sig = { ...c };
      if (n) sig[p.id] = n;
      else delete sig[p.id];
      return sig;
    });
  };
  const lineas = productos.filter((p) => carrito[p.id]);
  const total = lineas.reduce((a, p) => a + p.precio * carrito[p.id], 0);
  const visibles = productos.filter((p) => p.nombre.toLowerCase().includes(buscar.trim().toLowerCase()));

  const cobrar = () => {
    const fd = new FormData();
    for (const p of lineas) {
      fd.append("prod", String(p.id));
      fd.append("cant", String(carrito[p.id]));
    }
    fd.set("metodo", metodo);
    if (cliente.trim()) fd.set("cliente", cliente.trim());
    cobrado.current = total;
    startTransition(() => enviar(fd));
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section className="space-y-3" aria-label="Productos a la venta">
        {productos.length > 6 && (
          <label className="relative block">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
            <input className="input pl-11" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto" />
          </label>
        )}
        <div className="grid gap-3 grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visibles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => cambiar(p, 1)}
              disabled={(carrito[p.id] ?? 0) >= p.stock}
              className="card card-hover flex cursor-pointer flex-col items-start gap-1 p-4 text-left disabled:cursor-not-allowed disabled:opacity-50"
            >
              {p.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.foto} alt="" className="mb-2 aspect-square w-full rounded-lg object-cover" />
              ) : (
                <span className="mb-2 grid aspect-square w-full place-items-center rounded-lg bg-well text-faint">
                  <Package size={40} strokeWidth={1.2} />
                </span>
              )}
              <span className="text-[15px] font-semibold">{p.nombre}</span>
              <span className="text-lg font-bold tabular-nums text-brand">{fmtMoneda(p.precio)}</span>
              <span className="text-xs text-muted">{p.stock} disponibles</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-4 p-5 lg:sticky lg:top-4" aria-label="Cuenta">
        {aviso && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{aviso}</p>}
        {estado.error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-danger">{estado.error}</p>}
        {lineas.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">Toca un producto para agregarlo a la cuenta.</p>
        ) : (
          <ul className="space-y-3">
            {lineas.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.nombre}</span>
                  <span className="block text-xs tabular-nums text-muted">{fmtMoneda(p.precio * carrito[p.id])}</span>
                </span>
                <button type="button" className="btn-accion" onClick={() => cambiar(p, -1)} aria-label={`Quitar uno de ${p.nombre}`}>
                  <Minus size={14} />
                </button>
                <span className="w-8 text-center font-bold tabular-nums">{carrito[p.id]}</span>
                <button type="button" className="btn-accion" onClick={() => cambiar(p, 1)} aria-label={`Agregar uno de ${p.nombre}`}>
                  <Plus size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-baseline justify-between border-t border-line pt-3">
          <span className="font-semibold">Total</span>
          <span className="text-2xl font-bold tabular-nums">{fmtMoneda(total)}</span>
        </div>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Método de pago">
          {METODOS.map(({ v, l, icono: Icono }) => (
            <button key={v} type="button" role="radio" aria-checked={metodo === v} onClick={() => setMetodo(v)} className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl py-3 text-xs font-semibold transition ${metodo === v ? "bg-brand text-white" : "bg-well text-ink hover:text-brand"}`}>
              <Icono size={18} />
              {l}
            </button>
          ))}
        </div>
        {metodo === "efectivo" && !cajaAbierta && (
          <p className="text-xs font-medium text-amber-800">
            La caja está cerrada. <a href="/caja" className="underline">Ábrela</a> para recibir efectivo.
          </p>
        )}
        <input className="input" value={cliente} onChange={(e) => setCliente(e.target.value)} maxLength={120} placeholder="Nombre del cliente (opcional)" aria-label="Cliente" />
        <button type="button" className="btn-primary w-full" onClick={cobrar} disabled={enviando || !lineas.length || (metodo === "efectivo" && !cajaAbierta)}>
          {enviando ? "Registrando…" : "Cobrar"}
        </button>
      </section>
    </div>
  );
}
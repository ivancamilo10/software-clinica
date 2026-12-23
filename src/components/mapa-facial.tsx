"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { Minus, Plus, Trash2, X } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { firmarAplicacion } from "@/lib/aplicaciones-actions";
import type { Insumo } from "@/lib/aplicaciones";
import { COLORES_PRODUCTO, fmtCantidad, MAX_PRODUCTOS, MAX_PUNTOS, redondear, tipoDe, TIPOS_APLICACION, totales, zonaCercana, ZONAS_FACIALES, type Contenido, type Producto, type Punto, type TipoAplicacion } from "@/lib/mapa-facial";
import { Rostro3D } from "./rostro-3d";

const nuevoProducto = (tipo: TipoAplicacion = "toxina"): Producto => ({ tipo, nombre: "", lote: "" });

/** Suma o resta sin pasarse de los límites del tipo de producto. */
function Cantidad({ valor, tipo, etiqueta, alCambiar }: { valor: number; tipo: string; etiqueta: string; alCambiar: (n: number) => void }) {
  const t = tipoDe(tipo);
  const poner = (n: number) => alCambiar(Math.min(t.max, Math.max(0, redondear(n))));
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={etiqueta}>
      <button type="button" className="btn-circle" aria-label="Menos" disabled={valor <= t.paso} onClick={() => poner(valor - t.paso)}>
        <Minus size={16} />
      </button>
      <input type="number" inputMode="decimal" min={0} max={t.max} step="any" value={valor || ""} onChange={(e) => poner(Number(e.target.value))} aria-label={etiqueta} className="input !w-20 text-center font-semibold tabular-nums" />
      <button type="button" className="btn-circle" aria-label="Más" onClick={() => poner(valor + t.paso)}>
        <Plus size={16} />
      </button>
      <span className="text-sm text-muted">{t.unidad}</span>
    </div>
  );
}

export function MapaFacial({ pacienteId, insumos, ultima, avisa = false, hoy }: { pacienteId?: number; insumos: Insumo[]; ultima?: Contenido | null; avisa?: boolean; hoy: string }) {
  const [clave] = useState(() => crypto.randomUUID());
  const [productos, setProductos] = useState<Producto[]>([nuevoProducto()]);
  const [cantidades, setCantidades] = useState<number[]>([tipoDe("toxina").inicial]);
  const [puntos, setPuntos] = useState<Punto[]>([]);
  const [activo, setActivo] = useState(0);
  const [elegido, setElegido] = useState<number | null>(null);
  const [nota, setNota] = useState("");
  const [retoque, setRetoque] = useState("");
  const lista = useId();

  const p = productos[activo];
  const lotes = insumos.find((x) => x.nombre === p.nombre)?.lotes ?? [];
  const resumen = useMemo(() => totales({ productos, puntos }), [productos, puntos]);
  const punto = elegido === null ? null : puntos[elegido];

  const cambiarProducto = (d: Partial<Producto>) => setProductos((l) => l.map((x, i) => (i === activo ? { ...x, ...d } : x)));
  const cambiarPunto = (d: Partial<Punto>) => setPuntos((l) => l.map((x, i) => (i === elegido ? { ...x, ...d } : x)));

  const cantidad = cantidades[activo];
  const agregar = useCallback(
    (t: Pick<Punto, "x" | "y" | "z" | "n">, zona?: string) => {
      if (!cantidad) return;
      setElegido(null);
      setPuntos((l) => (l.length >= MAX_PUNTOS ? l : [...l, { ...t, p: activo, c: cantidad, zona: zona ?? zonaCercana(t.x, t.y, t.z) }]));
    },
    [activo, cantidad],
  );

  const agregarEnZona = (k: string) => {
    const z = ZONAS_FACIALES.find((q) => q.k === k);
    if (!z) return;
    // Las zonas anchas tienen varios lugares: cada punto nuevo usa el siguiente.
    const [x, y, w, a, b, c] = z.en[puntos.filter((q) => q.zona === k).length % z.en.length];
    agregar({ x, y, z: w, n: [a, b, c] }, k);
  };

  const quitarProducto = (i: number) => {
    setProductos((l) => l.filter((_, j) => j !== i));
    setCantidades((l) => l.filter((_, j) => j !== i));
    setPuntos((l) => l.filter((q) => q.p !== i).map((q) => (q.p > i ? { ...q, p: q.p - 1 } : q)));
    setActivo(0);
    setElegido(null);
  };

  /** Copia puntos y cantidades de la vez pasada. El lote se escribe de nuevo: es otro frasco. */
  const repetir = () => {
    if (!ultima) return;
    setProductos(ultima.productos.map((x) => ({ tipo: x.tipo, nombre: x.nombre, lote: "" })));
    setCantidades(ultima.productos.map((x) => tipoDe(x.tipo).inicial));
    setPuntos(ultima.puntos);
    setActivo(0);
    setElegido(null);
  };

  const enMeses = (dias: number, meses: number) => {
    const d = new Date(`${hoy}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + meses);
    d.setUTCDate(d.getUTCDate() + dias);
    setRetoque(d.toISOString().slice(0, 10));
  };

  const vencido = p.venceEn && p.venceEn < hoy;
  const cuerpo = (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0 space-y-3 xl:sticky xl:top-24">
        <Rostro3D puntos={puntos} elegido={elegido} onTocar={agregar} onElegir={setElegido} />
        {punto && elegido !== null ? (
          <div className="card flex flex-wrap items-center gap-3 p-3" role="group" aria-label={`Editar el punto ${elegido + 1}`}>
            <select value={punto.zona} onChange={(e) => cambiarPunto({ zona: e.target.value })} aria-label="Zona del punto" className="input !w-52">
              {ZONAS_FACIALES.map((z) => (
                <option key={z.k} value={z.k}>
                  {z.l}
                </option>
              ))}
            </select>
            <Cantidad valor={punto.c} tipo={productos[punto.p].tipo} etiqueta="Cantidad de este punto" alCambiar={(c) => cambiarPunto({ c })} />
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                className="btn-accion"
                onClick={() => {
                  setPuntos((l) => l.filter((_, i) => i !== elegido));
                  setElegido(null);
                }}
              >
                <Trash2 size={15} /> Quitar punto
              </button>
              <button type="button" className="btn-accion" onClick={() => setElegido(null)}>
                Listo
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">Arrastra para girar y toca para marcar. Toca un punto para cambiarlo. «Derecha» e «izquierda» son las del paciente.</p>
        )}
      </div>

      <div className="space-y-5">
        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">Producto</h2>
            {ultima && puntos.length === 0 && (
              <button type="button" onClick={repetir} className="text-sm font-semibold text-brand hover:underline">
                Copiar la última aplicación
              </button>
            )}
          </div>
          {productos.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {productos.map((x, i) => (
                <button key={i} type="button" aria-pressed={i === activo} onClick={() => setActivo(i)} className="ficha-foto gap-2 aria-pressed:!bg-brand-50 aria-pressed:!text-ink aria-pressed:ring-2 aria-pressed:ring-brand">
                  <span className="size-3 rounded-full" style={{ background: COLORES_PRODUCTO[i] }} aria-hidden />
                  {x.nombre || `Producto ${i + 1}`}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-well p-1" role="group" aria-label="Tipo de producto">
            {TIPOS_APLICACION.map((t) => (
              <button
                key={t.v}
                type="button"
                aria-pressed={p.tipo === t.v}
                // Cambiar de tipo cambia la unidad: con puntos ya marcados, las cantidades dejarían de tener sentido.
                disabled={p.tipo !== t.v && puntos.some((q) => q.p === activo)}
                onClick={() => {
                  cambiarProducto({ tipo: t.v });
                  setCantidades((l) => l.map((c, i) => (i === activo ? t.inicial : c)));
                }}
                className="min-h-10 cursor-pointer rounded-md px-1 text-sm font-semibold text-muted disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow"
              >
                {t.l}
              </button>
            ))}
          </div>
          <Field label="Nombre del producto">
            <input value={p.nombre} onChange={(e) => cambiarProducto({ nombre: e.target.value })} list={`${lista}-p`} maxLength={140} className="input" placeholder="Marca y presentación" autoComplete="off" />
          </Field>
          <datalist id={`${lista}-p`}>
            {insumos.map((x) => (
              <option key={x.nombre} value={x.nombre} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lote">
              <input
                value={p.lote}
                onChange={(e) => {
                  const l = lotes.find((x) => x.lote === e.target.value);
                  cambiarProducto({ lote: e.target.value, ...(l?.venceEn && { venceEn: l.venceEn }) });
                }}
                list={`${lista}-l`}
                maxLength={40}
                className="input"
                autoComplete="off"
              />
            </Field>
            <datalist id={`${lista}-l`}>
              {lotes.map((x) => (
                <option key={x.lote} value={x.lote} />
              ))}
            </datalist>
            <Field label="Vence">
              <input type="date" value={p.venceEn ?? ""} onChange={(e) => cambiarProducto({ venceEn: e.target.value || undefined })} className="input" />
            </Field>
          </div>
          {vencido && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-danger">
              Este lote ya venció. Revisa el frasco antes de aplicarlo.
            </p>
          )}
          <div>
            <p className="label mb-1.5">Cantidad en cada punto que marques</p>
            <Cantidad valor={cantidad} tipo={p.tipo} etiqueta="Cantidad por punto" alCambiar={(n) => setCantidades((l) => l.map((c, i) => (i === activo ? n : c)))} />
          </div>
          <Field label="Agregar por zona, sin tocar el rostro">
            <select value="" onChange={(e) => agregarEnZona(e.target.value)} className="input">
              <option value="">Elige una zona</option>
              {ZONAS_FACIALES.map((z) => (
                <option key={z.k} value={z.k}>
                  {z.l}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            {productos.length < MAX_PRODUCTOS && (
              <button
                type="button"
                className="btn-accion"
                onClick={() => {
                  setProductos((l) => [...l, nuevoProducto("relleno")]);
                  setCantidades((l) => [...l, tipoDe("relleno").inicial]);
                  setActivo(productos.length);
                }}
              >
                <Plus size={15} /> Otro producto
              </button>
            )}
            {productos.length > 1 && (
              <button type="button" className="btn-accion" onClick={() => quitarProducto(activo)}>
                <X size={15} /> Quitar este y sus puntos
              </button>
            )}
          </div>
        </section>

        <section className="card space-y-4 p-5" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">Lo aplicado</h2>
            {puntos.length > 0 && (
              <button
                type="button"
                className="text-sm font-semibold text-brand hover:underline"
                onClick={() => {
                  setPuntos((l) => l.slice(0, -1));
                  setElegido(null);
                }}
              >
                Deshacer el último
              </button>
            )}
          </div>
          {puntos.length === 0 ? (
            <p className="text-sm text-muted">Toca el rostro donde se aplicó. Aquí se suman las cantidades por zona.</p>
          ) : (
            resumen
              .filter((t) => t.zonas.length)
              .map((t, i) => (
                <div key={i}>
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span className="size-3 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
                      <span className="truncate">{t.producto.nombre || tipoDe(t.producto.tipo).l}</span>
                    </span>
                    <span className="shrink-0 text-xl font-semibold tabular-nums">{fmtCantidad(t.total, t.producto.tipo)}</span>
                  </p>
                  <ul className="mt-1 text-sm">
                    {t.zonas.map((z) => (
                      <li key={z.zona} className="flex justify-between gap-3 border-t border-line py-1.5">
                        <span>
                          {z.zona} <span className="text-muted">({z.puntos === 1 ? "1 punto" : `${z.puntos} puntos`})</span>
                        </span>
                        <span className="tabular-nums">{fmtCantidad(z.total, t.producto.tipo)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
          )}
        </section>

        {pacienteId && (
          <section className="card space-y-4 p-5">
            <Field label="Nota (técnica, dilución, reacción)">
              <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1500} rows={3} className="input" />
            </Field>
            <div className="space-y-2">
              <Field label="Fecha de retoque o control">
                <input type="date" name="retoque" min={hoy} value={retoque} onChange={(e) => setRetoque(e.target.value)} className="input" />
              </Field>
              <div className="flex flex-wrap gap-2">
                {([["15 días", 15, 0], ["3 meses", 0, 3], ["4 meses", 0, 4], ["6 meses", 0, 6]] as const).map(([l, d, m]) => (
                  <button key={l} type="button" onClick={() => enMeses(d, m)} className="btn-accion">
                    {l}
                  </button>
                ))}
              </div>
              <p className="text-[13px] text-muted">{avisa ? "Una semana antes le escribimos por WhatsApp para que agende." : "Este paciente no recibe avisos por WhatsApp: el retoque aparecerá en Tareas para llamarlo."}</p>
            </div>
            <input type="hidden" name="pacienteId" value={pacienteId} />
            <input type="hidden" name="clave" value={clave} />
            <input type="hidden" name="contenido" value={JSON.stringify({ productos: productos.map((x) => ({ ...x, venceEn: x.venceEn || undefined })), puntos, nota } satisfies Contenido)} />
            <SubmitButton>Firmar y guardar</SubmitButton>
            <p className="text-[13px] text-muted">Queda en la historia clínica con tu nombre y registro. Después no se edita: si hay un error, se anula y se hace de nuevo.</p>
          </section>
        )}
      </div>
    </div>
  );
  return pacienteId ? <ActionForm action={firmarAplicacion}>{cuerpo}</ActionForm> : cuerpo;
}

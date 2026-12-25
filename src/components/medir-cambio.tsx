"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import type { ParAjustado } from "@/lib/foto-ajuste";
import { MAX_ZONAS, medir, MODOS, resumenCambio, type Modo, type Zona } from "@/lib/foto-medida";
import { guardarMedicion } from "@/lib/mediciones-actions";

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const MINIMO = 0.03;
/** El óvalo deja lugar alrededor: ahí está la piel con la que se compara. */
const dentro = (z: Zona): Zona => {
  const [rx, ry] = [limitar(z.rx, MINIMO, 0.4), limitar(z.ry, MINIMO, 0.4)];
  return { rx, ry, x: limitar(z.x, rx, 1 - rx), y: limitar(z.y, ry, 1 - ry) };
};

/** Se rodea la mancha en la foto de antes y se ve cuánto se distingue en cada una. Es una medida de apoyo. */
export function MedirCambio({ par, src, guardar }: { par: ParAjustado; src: string; guardar?: { pacienteId: number; antesId: number; despuesId: number } }) {
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [modo, setModo] = useState<Modo>("mancha");
  const [marcas, setMarcas] = useState(true);
  const [trazando, setTrazando] = useState(false);
  const r = useMemo(() => (zonas.length && !trazando ? medir(par.antes, par.despues, zonas, modo) : null), [zonas, modo, par, trazando]);
  const medida = r && !("error" in r) ? r : null;
  const cifra = (l: { area: number; tono: number }) => ({ area: +l.area.toFixed(2), tono: +l.tono.toFixed(2) });

  const cambiar = (n: number, z: Partial<Zona>) => setZonas((v) => v.map((q, i) => (i === n ? dentro({ ...q, ...z }) : q)));
  return (
    <section className="space-y-4 rounded-xl border border-line p-4" aria-label="Medir el cambio">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Rodea la mancha en la foto de antes</h3>
          <p className="text-sm text-muted">Arrastra el dedo o el ratón para hacer un óvalo. No incluyas cejas, labios ni pelo.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Qué medir">
          {(Object.keys(MODOS) as Modo[]).map((k) => (
            <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-well px-3.5 text-sm font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand">
              <input type="radio" name="modo-medida" checked={modo === k} onChange={() => setModo(k)} /> {MODOS[k].l}
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Foto rotulo="Antes" src={src} par={par} marca={marcas ? medida?.marcas.antes : undefined} zonas={zonas} editar={{ cambiar, quitar: (n) => setZonas((v) => v.filter((_, i) => i !== n)), agregar: (z) => setZonas((v) => (v.length < MAX_ZONAS ? [...v, dentro(z)] : v)), trazando: setTrazando }} />
        <Foto rotulo="Después, ajustada" src={par.url} par={par} marca={marcas ? medida?.marcas.despues : undefined} zonas={zonas} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost" disabled={zonas.length >= MAX_ZONAS} onClick={() => setZonas((v) => [...v, dentro({ x: 0.5, y: 0.5, rx: 0.12, ry: 0.12 })])}>
          <Plus size={16} /> Agregar óvalo
        </button>
        {zonas.length > 0 && (
          <button type="button" className="btn-ghost" onClick={() => setZonas([])}>
            Quitar todo
          </button>
        )}
        {medida && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-sm font-medium">
            <input type="checkbox" checked={marcas} onChange={(e) => setMarcas(e.target.checked)} /> Mostrar lo que se midió
          </label>
        )}
      </div>

      <div aria-live="polite">
        {r && "error" in r && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">{r.error}</p>}
        {medida && (
          <div className="space-y-3">
            <p className="text-xl font-semibold">{resumenCambio(medida.cambio, modo)}</p>
            <table className="w-full max-w-lg text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 pr-3 font-medium">{MODOS[modo].que}</th>
                  <th className="px-3 py-1 text-right font-medium">Antes</th>
                  <th className="py-1 pl-3 text-right font-medium">Después</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <tr className="border-t border-line">
                  <td className="py-2 pr-3">Parte de la zona marcada</td>
                  <td className="px-3 text-right font-semibold">{Math.round(medida.antes.area)} %</td>
                  <td className="pl-3 text-right font-semibold">{Math.round(medida.despues.area)} %</td>
                </tr>
                <tr className="border-t border-line">
                  <td className="py-2 pr-3">Diferencia de tono</td>
                  <td className="px-3 text-right font-semibold">{medida.antes.tono.toFixed(1).replace(".", ",")}</td>
                  <td className="pl-3 text-right font-semibold">{medida.despues.tono.toFixed(1).replace(".", ",")}</td>
                </tr>
              </tbody>
            </table>
            {medida.avisos.length > 0 && (
              <ul className="space-y-1 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {medida.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
            {medida.cambio != null && guardar && (
              <ActionForm action={guardarMedicion} exito="Guardado en la historia." className="space-y-3" key={JSON.stringify([zonas, modo])}>
                <input type="hidden" name="pacienteId" value={guardar.pacienteId} />
                <input type="hidden" name="antesId" value={guardar.antesId} />
                <input type="hidden" name="despuesId" value={guardar.despuesId} />
                <input type="hidden" name="modo" value={modo} />
                <input type="hidden" name="resultado" value={JSON.stringify({ zonas, antes: cifra(medida.antes), despues: cifra(medida.despues), avisos: medida.avisos })} />
                <label className="flex max-w-lg flex-col gap-1.5">
                  <span className="label">Tu interpretación (opcional)</span>
                  <textarea name="nota" className="input" rows={2} maxLength={500} />
                </label>
                <SubmitButton>Guardar en la historia</SubmitButton>
              </ActionForm>
            )}
          </div>
        )}
      </div>
      <p className="text-sm text-muted">Es una medida de apoyo sobre las fotos: la luz, el maquillaje o el bronceado la alteran. El resultado lo interpreta el profesional.</p>
    </section>
  );
}

type Editar = { cambiar: (n: number, z: Partial<Zona>) => void; quitar: (n: number) => void; agregar: (z: Zona) => void; trazando: (v: boolean) => void };

function Foto({ rotulo, src, par, marca, zonas, editar }: { rotulo: string; src: string; par: ParAjustado; marca?: Uint8Array; zonas: Zona[]; editar?: Editar }) {
  const { w, h } = par.antes;
  const lienzo = useRef<HTMLCanvasElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const gesto = useRef<{ x: number; y: number; mueve?: number; zona?: Zona }>(undefined);
  const [nueva, setNueva] = useState<Zona>();

  useEffect(() => {
    const x = lienzo.current?.getContext("2d");
    if (!x) return;
    const im = x.createImageData(w, h);
    if (marca) for (let i = 0; i < marca.length; i++) if (marca[i]) im.data.set([15, 98, 254, 105], i * 4);
    x.putImageData(im, 0, 0);
  }, [marca, w, h]);

  const punto = (e: React.PointerEvent) => {
    const r = caja.current!.getBoundingClientRect();
    return { x: limitar((e.clientX - r.left) / r.width, 0, 1), y: limitar((e.clientY - r.top) / r.height, 0, 1) };
  };
  const eventos = editar && {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button || (e.target as Element).closest("[data-quitar]")) return;
      const n = (e.target as HTMLElement).closest<HTMLElement>("[data-zona]")?.dataset.zona;
      e.currentTarget.setPointerCapture(e.pointerId);
      gesto.current = { ...punto(e), ...(n && { mueve: Number(n), zona: zonas[Number(n)] }) };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const g = gesto.current;
      if (!g) return;
      const p = punto(e);
      if (g.mueve != null && g.zona) {
        editar.trazando(true);
        editar.cambiar(g.mueve, { x: g.zona.x + p.x - g.x, y: g.zona.y + p.y - g.y });
      } else if (zonas.length < MAX_ZONAS) setNueva({ x: (p.x + g.x) / 2, y: (p.y + g.y) / 2, rx: Math.abs(p.x - g.x) / 2, ry: Math.abs(p.y - g.y) / 2 });
    },
    onPointerUp: () => {
      if (nueva && nueva.rx > MINIMO / 2 && nueva.ry > MINIMO / 2) editar.agregar(nueva);
      gesto.current = undefined;
      setNueva(undefined);
      editar.trazando(false);
    },
    onPointerCancel: () => {
      gesto.current = undefined;
      setNueva(undefined);
      editar.trazando(false);
    },
  };
  const teclas = (n: number, z: Zona) => (e: React.KeyboardEvent) => {
    if (!editar) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      editar.cambiar(n, e.shiftKey ? { rx: z.rx + d[0] * 0.01, ry: z.ry - d[1] * 0.01 } : { x: z.x + d[0] * 0.01, y: z.y + d[1] * 0.01 });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      editar.quitar(n);
    }
  };
  const forma = (z: Zona) => ({ left: `${(z.x - z.rx) * 100}%`, top: `${(z.y - z.ry) * 100}%`, width: `${z.rx * 200}%`, height: `${z.ry * 200}%` });
  const borde = "absolute rounded-[50%] border-2 border-white shadow-[0_0_0_1.5px_rgba(15,23,42,.65)]";
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">{rotulo}</p>
      <div ref={caja} {...eventos} className={`relative mx-auto w-full select-none overflow-hidden rounded-lg bg-ink ${editar ? "cursor-crosshair touch-none" : ""}`} style={{ aspectRatio: w / h, maxWidth: `calc(70dvh * ${w / h})` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión */}
        <img src={src} alt={rotulo} draggable={false} className="pointer-events-none absolute inset-0 size-full object-cover" />
        <canvas ref={lienzo} width={w} height={h} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
        {zonas.map((z, n) =>
          editar ? (
            <div key={n} data-zona={n} role="group" tabIndex={0} aria-label={`Óvalo ${n + 1}. Flechas para moverlo, mayúsculas y flechas para el tamaño, suprimir para quitarlo.`} onKeyDown={teclas(n, z)} className={`${borde} cursor-move`} style={forma(z)}>
              <button type="button" data-quitar tabIndex={-1} aria-label={`Quitar el óvalo ${n + 1}`} onClick={() => editar.quitar(n)} className={`absolute left-1/2 grid size-9 -translate-x-1/2 place-items-center ${z.y - z.ry > 0.16 ? "-top-9" : "-bottom-9"}`}>
                <span className="grid size-6 place-items-center rounded-full bg-white text-ink shadow">
                  <X size={14} />
                </span>
              </button>
            </div>
          ) : (
            <span key={n} aria-hidden className={borde} style={forma(z)} />
          ),
        )}
        {nueva && <span aria-hidden className={`${borde} border-dashed`} style={forma(nueva)} />}
      </div>
    </div>
  );
}

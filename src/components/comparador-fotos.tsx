"use client";

import { useState } from "react";

export type Lado = { src: string; etiqueta: string };

/** Antes y después en el mismo cuadro: se arrastra la división para ver el cambio. */
export function ComparadorFotos({ antes, despues, zona }: { antes: Lado[]; despues: Lado[]; zona: string }) {
  const [corte, setCorte] = useState(50);
  const [a, setA] = useState(0);
  const [d, setD] = useState(0);
  const [proporcion, setProporcion] = useState(4 / 3);
  const izq = antes[a] ?? antes[0];
  const der = despues[d] ?? despues[0];
  if (!izq || !der) return null;
  const elegir = (rotulo: string, lista: Lado[], valor: number, cambiar: (n: number) => void) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="label">{rotulo}</span>
      {lista.length === 1 ? (
        <span className="text-sm font-semibold">{lista[0].etiqueta}</span>
      ) : (
        <select className="input h-10 py-0 text-sm" value={valor} onChange={(e) => cambiar(Number(e.target.value))}>
          {lista.map((l, i) => (
            <option key={l.src} value={i}>
              {l.etiqueta}
            </option>
          ))}
        </select>
      )}
    </label>
  );
  return (
    <figure className="space-y-3">
      <div className="relative mx-auto max-h-[75dvh] select-none overflow-hidden rounded-xl bg-ink" style={{ aspectRatio: proporcion, maxWidth: `calc(75dvh * ${proporcion})` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión */}
        <img src={der.src} alt={`${zona}, después`} draggable={false} className="absolute inset-0 size-full object-cover" />
        {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión */}
        <img
          src={izq.src}
          alt={`${zona}, antes`}
          draggable={false}
          onLoad={(e) => setProporcion(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 4 / 3)}
          className="absolute inset-0 size-full object-cover"
          style={{ clipPath: `inset(0 ${100 - corte}% 0 0)` }}
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${corte}%` }}>
          <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-lg font-bold text-brand shadow-[var(--shadow-float)]">↔</span>
        </span>
        <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-ink/75 px-2 py-1 text-xs font-bold text-white">Antes</span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-md bg-brand px-2 py-1 text-xs font-bold text-white">Después</span>
        <input type="range" min={0} max={100} value={corte} onChange={(e) => setCorte(Number(e.target.value))} aria-label={`Comparar antes y después de ${zona}`} className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0" />
      </div>
      <figcaption className="flex gap-4">
        {elegir("Antes", antes, a, setA)}
        {elegir("Después", despues, d, setD)}
      </figcaption>
    </figure>
  );
}

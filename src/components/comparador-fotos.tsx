"use client";

import { useState } from "react";
import { CompartirFotos, type DatosCompartir } from "@/components/compartir-fotos";
import { MarcoComparador } from "@/components/marco-comparador";

export type Lado = { src: string; etiqueta: string; id?: number; fecha?: string };

/** Antes y después en el mismo cuadro: se arrastra la división para ver el cambio. */
export function ComparadorFotos({ antes, despues, zona, compartir }: { antes: Lado[]; despues: Lado[]; zona: string; compartir?: DatosCompartir }) {
  const [a, setA] = useState(0);
  const [d, setD] = useState(0);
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
      <MarcoComparador antes={izq.src} despues={der.src} zona={zona} />
      <figcaption className="flex gap-4">
        {elegir("Antes", antes, a, setA)}
        {elegir("Después", despues, d, setD)}
      </figcaption>
      {compartir && izq.id && izq.fecha && der.id && der.fecha && <CompartirFotos antes={{ id: izq.id, fecha: izq.fecha }} despues={{ id: der.id, fecha: der.fecha }} zona={zona} datos={compartir} />}
    </figure>
  );
}

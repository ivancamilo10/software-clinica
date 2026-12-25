"use client";

import { useEffect, useState } from "react";
import { CompartirFotos, type DatosCompartir } from "@/components/compartir-fotos";
import { MarcoComparador } from "@/components/marco-comparador";
import { MedirCambio } from "@/components/medir-cambio";
import { LoaderCircle, ScanFace } from "@/components/iconos";
import { ajustarPar, type ParAjustado } from "@/lib/foto-ajuste";

export type Lado = { src: string; etiqueta: string; id?: number; fecha?: string };

/** `medir`: además de igualar encuadre y luz, deja medir. Con `pacienteId`, también guardar en la historia. */
export type Ajustar = { medir: boolean; pacienteId?: number };
type Estado = { clave: string; par?: ParAjustado; error?: string };

/** Antes y después en el mismo cuadro: se arrastra la división para ver el cambio. */
export function ComparadorFotos({ antes, despues, zona, compartir, ajustar }: { antes: Lado[]; despues: Lado[]; zona: string; compartir?: DatosCompartir; ajustar?: Ajustar }) {
  const [a, setA] = useState(0);
  const [d, setD] = useState(0);
  const izq = antes[a] ?? antes[0];
  const der = despues[d] ?? despues[0];
  const clave = `${izq?.src} ${der?.src}`;
  const [estado, setEstado] = useState<Estado>();
  const [original, setOriginal] = useState(false);
  const url = estado?.par?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (!izq || !der) return null;
  // Al elegir otra foto, lo calculado con la anterior deja de valer.
  const actual = estado?.clave === clave ? estado : undefined;
  const par = actual?.par;
  const calcular = async () => {
    setEstado({ clave });
    setOriginal(false);
    await new Promise((r) => setTimeout(r, 50)); // deja pintar «Ajustando…»
    try {
      const nuevo = await ajustarPar(izq.src, der.src);
      setEstado((v) => (v?.clave === clave ? { clave, par: nuevo } : v));
    } catch (e) {
      setEstado((v) => (v?.clave === clave ? { clave, error: e instanceof Error ? e.message : "No se pudieron ajustar." } : v));
    }
  };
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
      <MarcoComparador antes={izq.src} despues={par && !original ? par.url : der.src} zona={zona} />
      <figcaption className="flex gap-4">
        {elegir("Antes", antes, a, setA)}
        {elegir("Después", despues, d, setD)}
      </figcaption>
      {ajustar &&
        (par ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div role="group" aria-label="Versión de las fotos" className="flex rounded-lg bg-well p-1">
              {[false, true].map((v) => (
                <button key={String(v)} type="button" aria-pressed={original === v} onClick={() => setOriginal(v)} className={`min-h-10 rounded-md px-3.5 text-sm font-semibold ${original === v ? "bg-white text-brand shadow-sm" : "text-muted"}`}>
                  {v ? "Originales" : "Ajustadas"}
                </button>
              ))}
            </div>
            <p className="min-w-56 flex-1 text-sm text-muted">{original ? "Así se tomaron las fotos." : "Mismo encuadre y luz para comparar. La foto guardada no cambia."}</p>
          </div>
        ) : (
          <button type="button" className="btn-ghost" disabled={!!actual && !actual.error} onClick={() => void calcular()}>
            {actual && !actual.error ? <LoaderCircle size={16} className="animate-spin" /> : <ScanFace size={16} />} {actual && !actual.error ? "Ajustando…" : ajustar.medir ? "Igualar y medir el cambio" : "Igualar encuadre y luz"}
          </button>
        ))}
      {actual?.error && (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          {actual.error}
        </p>
      )}
      {ajustar?.medir && par && <MedirCambio key={par.url} par={par} src={izq.src} guardar={ajustar.pacienteId && izq.id && der.id ? { pacienteId: ajustar.pacienteId, antesId: izq.id, despuesId: der.id } : undefined} />}
      {compartir && izq.id && izq.fecha && der.id && der.fecha && <CompartirFotos antes={{ id: izq.id, fecha: izq.fecha }} despues={{ id: der.id, fecha: der.fecha }} zona={zona} datos={compartir} />}
    </figure>
  );
}

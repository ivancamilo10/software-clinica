"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Minus, Plus } from "@/components/iconos";
import { nombreZona, ZONAS } from "@/lib/dermatologia-zonas";
import type { Cuerpo } from "./cuerpo-motor";

/** Cuerpo en 3D para ubicar una lesión. La lista de abajo hace lo mismo con el teclado o si el equipo no puede mostrar 3D. */
export function MapaCorporal({ conteo, nombre }: { conteo: Record<string, number>; nombre: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const capa = useRef<HTMLDivElement>(null);
  const motor = useRef<Cuerpo | null>(null);
  const [sel, setSel] = useState("");
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const marcas = Object.keys(conteo).filter((k) => conteo[k] > 0);

  const ubicar = useCallback(() => {
    for (const b of (capa.current?.children ?? []) as unknown as Iterable<HTMLElement>) {
      const en = motor.current?.ubicar(b.dataset.zona ?? "");
      b.style.visibility = en ? "visible" : "hidden";
      if (en) b.style.transform = `translate(${en.x}px, ${en.y}px) translate(-50%, -50%)`;
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const { crearCuerpo } = await import("./cuerpo-motor");
        if (!vigente || !lienzo.current) return;
        const m = await crearCuerpo(lienzo.current, { tocar: setSel, dibujar: ubicar });
        if (!vigente) return m.destruir();
        motor.current = m;
        setEstado("listo");
      } catch (e) {
        console.error("Cuerpo 3D:", e);
        if (vigente) setEstado("error");
      }
    })();
    return () => {
      vigente = false;
      motor.current?.destruir();
      motor.current = null;
    };
  }, [ubicar]);

  const conLesiones = marcas.join();
  useEffect(() => {
    if (estado === "listo") motor.current?.pintarZonas(sel, conLesiones.split(","));
  }, [sel, conLesiones, estado]);

  const listo = estado === "listo";
  return (
    <div className="space-y-4">
      <div className="relative -mx-4 -mt-4 overflow-hidden rounded-t-[inherit] border-b border-line bg-gradient-to-b from-white to-[#eaf1fb]">
        <div className="relative h-[min(60dvh,460px)] min-h-80 w-full select-none" data-cuerpo={estado}>
          {!listo && (
            // eslint-disable-next-line @next/next/no-img-element -- recurso propio, ya optimizado
            <img src="/modelos/cuerpo-frente-1.webp" alt="" className={`absolute inset-0 size-full object-contain ${estado === "cargando" ? "animate-pulse opacity-60" : "opacity-40"}`} />
          )}
          <canvas ref={lienzo} aria-label="Cuerpo en 3D. Arrastra para girarlo y toca la zona de la lesión." className={`absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity duration-300 ${listo ? "opacity-100" : "opacity-0"}`} />
          <div ref={capa} className="pointer-events-none absolute inset-0 overflow-hidden">
            {marcas.map((k) => (
              <span key={k} data-zona={k} title={`${nombreZona(k)}: ${conteo[k]}`} className="invisible absolute left-0 top-0 grid h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-[#c0304a] px-1 text-[11px] font-bold leading-none text-white shadow">
                {conteo[k]}
              </span>
            ))}
          </div>
          {estado === "cargando" && (
            <p role="status" className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-2 text-sm text-muted">
              <LoaderCircle size={16} className="animate-spin" /> Preparando el cuerpo
            </p>
          )}
          {estado === "error" && <p className="absolute inset-x-6 bottom-6 rounded-lg bg-white p-3 text-center text-sm shadow">Este equipo no pudo mostrar el cuerpo en 3D. Elige la zona de la lista.</p>}
          {listo && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 [&_button]:pointer-events-auto">
              <div className="flex gap-1.5" role="group" aria-label="Vista del cuerpo">
                <button type="button" onClick={() => motor.current?.mirar("frente")} className="btn-accion">
                  Frente
                </button>
                <button type="button" onClick={() => motor.current?.mirar("espalda")} className="btn-accion">
                  Espalda
                </button>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => motor.current?.acercar(-1)} className="btn-accion w-10 justify-center !px-0" aria-label="Alejar">
                  <Minus size={16} />
                </button>
                <button type="button" onClick={() => motor.current?.acercar(1)} className="btn-accion w-10 justify-center !px-0" aria-label="Acercar">
                  <Plus size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <label className="block">
        <span className="label">Zona del cuerpo</span>
        <select
          name={nombre}
          value={sel}
          onChange={(e) => {
            setSel(e.target.value);
            motor.current?.enfocar(e.target.value);
          }}
          className="input mt-1"
        >
          <option value="">Toca el cuerpo o elige aquí</option>
          {ZONAS.map((z) => (
            <option key={z.k} value={z.k}>
              {z.l}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

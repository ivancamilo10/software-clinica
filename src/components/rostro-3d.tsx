"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Minus, Plus } from "@/components/iconos";
import { COLORES_PRODUCTO, nombreZonaFacial, type Punto } from "@/lib/mapa-facial";
import type { Motor } from "./rostro-motor";

/** Rostro que se gira con el dedo. Las marcas son botones encima del lienzo: se leen nítidas y se alcanzan con el teclado. */
export function Rostro3D({ puntos, elegido, onTocar, onElegir }: { puntos: Punto[]; elegido: number | null; onTocar: (p: Pick<Punto, "x" | "y" | "z" | "n">) => void; onElegir: (i: number) => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const capa = useRef<HTMLDivElement>(null);
  const motor = useRef<Motor | null>(null);
  const actual = useRef({ puntos, onTocar });
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");

  const ubicar = useCallback(() => {
    const m = motor.current;
    if (!m || !capa.current) return;
    for (const b of capa.current.children as unknown as Iterable<HTMLElement>) {
      const p = actual.current.puntos[Number(b.dataset.i)];
      const en = p && m.ubicar(p);
      b.style.visibility = en ? "visible" : "hidden";
      if (en) b.style.transform = `translate(${en.x}px, ${en.y}px) translate(-50%, -50%)`;
    }
  }, []);

  useEffect(() => {
    actual.current = { puntos, onTocar };
    ubicar();
  }, [puntos, onTocar, ubicar]);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const { crearRostro } = await import("./rostro-motor");
        if (!vigente || !lienzo.current) return;
        const m = await crearRostro(lienzo.current, { tocar: (t) => actual.current.onTocar(t), dibujar: ubicar });
        if (!vigente) return m.destruir();
        motor.current = m;
        setEstado("listo");
      } catch (e) {
        console.error("Rostro 3D:", e);
        if (vigente) setEstado("error");
      }
    })();
    return () => {
      vigente = false;
      motor.current?.destruir();
      motor.current = null;
    };
  }, [ubicar]);

  const listo = estado === "listo";
  return (
    <div className="card relative overflow-hidden">
      <div className="relative h-[min(56dvh,640px)] min-h-80 lg:h-[min(68dvh,640px)] w-full select-none" data-rostro={estado}>
        {/* Mientras baja el modelo se ve la misma cara en foto: la pantalla nunca queda vacía. */}
        {!listo && (
          // eslint-disable-next-line @next/next/no-img-element -- recurso propio, ya optimizado
          <img src="/modelos/rostro-frente-1.jpg" alt="" className={`absolute inset-0 size-full object-contain p-4 ${estado === "cargando" ? "animate-pulse opacity-60" : "opacity-40"}`} />
        )}
        <canvas ref={lienzo} aria-label="Rostro en 3D. Arrastra para girarlo y toca para marcar un punto." className={`absolute inset-0 size-full touch-pan-y transition-opacity duration-300 ${listo ? "cursor-crosshair opacity-100" : "opacity-0"}`} />
        <div ref={capa} className="pointer-events-none absolute inset-0 overflow-hidden">
          {puntos.map((p, i) => (
            <button
              key={i}
              type="button"
              data-i={i}
              onClick={() => onElegir(i)}
              aria-pressed={elegido === i}
              aria-label={`Punto ${i + 1}: ${nombreZonaFacial(p.zona)}, ${p.c}`}
              className="pointer-events-auto invisible absolute left-0 top-0 grid h-6 min-w-6 cursor-pointer place-items-center rounded-full border-2 border-white px-1 text-[11px] font-bold leading-none text-white shadow aria-pressed:z-10 aria-pressed:h-8 aria-pressed:min-w-8 aria-pressed:text-[13px]"
              style={{ background: COLORES_PRODUCTO[p.p] }}
            >
              {p.c.toLocaleString("es-CO")}
            </button>
          ))}
        </div>
        {estado === "cargando" && (
          <p role="status" className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-2 text-sm text-muted">
            <LoaderCircle size={16} className="animate-spin" /> Preparando el rostro
          </p>
        )}
        {estado === "error" && <p className="absolute inset-x-6 bottom-6 rounded-lg bg-white p-3 text-center text-sm shadow">Este equipo no pudo mostrar el rostro en 3D. Marca los puntos con «Agregar por zona».</p>}
      </div>
      {listo && (
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5" role="group" aria-label="Vista del rostro">
            {([["Derecha", -60], ["Frente", 0], ["Izquierda", 60]] as const).map(([l, g]) => (
              <button key={l} type="button" onClick={() => motor.current?.mirar(g)} className="btn-accion">
                {l}
              </button>
            ))}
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
  );
}

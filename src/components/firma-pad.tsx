"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser } from "@/components/iconos";

/**
 * Cuadro para firmar con el dedo, el lápiz táctil o el ratón. Guarda la firma como imagen PNG
 * en un campo oculto (`name`), que viaja con el formulario.
 */
export function FirmaPad({ name = "firma" }: { name?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const salida = useRef<HTMLInputElement>(null);
  const dibujando = useRef(false);
  const [vacia, setVacia] = useState(true);

  useEffect(() => {
    const c = lienzo.current;
    if (!c) return;
    // Resolución propia del tamaño en pantalla, para que el trazo no se vea borroso.
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    const { width, height } = c.getBoundingClientRect();
    c.width = Math.round(width * ratio);
    c.height = Math.round(height * ratio);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0e1116";
  }, []);

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = lienzo.current?.getContext("2d");
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const { x, y } = punto(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1); // un toque también deja punto
    ctx.stroke();
  };
  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dibujando.current) return;
    const ctx = lienzo.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = punto(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const terminar = () => {
    if (!dibujando.current) return;
    dibujando.current = false;
    if (salida.current && lienzo.current) salida.current.value = lienzo.current.toDataURL("image/png");
    setVacia(false);
  };
  const borrar = () => {
    const c = lienzo.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    if (salida.current) salida.current.value = "";
    setVacia(true);
  };

  return (
    <div className="space-y-2">
      <div className="relative rounded-xl border border-dashed border-[#c5ccd6] bg-white">
        <canvas
          ref={lienzo}
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={terminar}
          onPointerCancel={terminar}
          className="block h-44 w-full touch-none rounded-xl"
          aria-label="Cuadro de firma"
        />
        {vacia && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-medium text-faint">Firme aquí</span>}
      </div>
      <input ref={salida} type="hidden" name={name} />
      <button type="button" onClick={borrar} className="btn-ghost h-8 text-xs">
        <Eraser size={13} /> Borrar firma
      </button>
    </div>
  );
}

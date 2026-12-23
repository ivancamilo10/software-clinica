"use client";

import { useEffect, useRef, useState } from "react";

/** Las dos fotos en el mismo cuadro. Se arrastra la división; con `animar`, la primera vez se mueve sola. */
export function MarcoComparador({ antes, despues, zona, animar, alto = "75dvh", etiquetaDespues = "Después" }: { antes: string; despues: string; zona: string; animar?: boolean; alto?: string; etiquetaDespues?: string }) {
  const [corte, setCorte] = useState(animar ? 100 : 50);
  const [proporcion, setProporcion] = useState(4 / 3);
  const cuadro = useRef(0);

  useEffect(() => {
    if (!animar) return;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let inicio = 0;
    const paso = (t: number) => {
      inicio ||= t;
      const x = quieto ? 1 : Math.min(1, Math.max(0, (t - inicio - 700) / 2600)); // deja ver el antes, y luego lo descubre
      const suave = x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
      setCorte(quieto ? 50 : 100 - 100 * suave);
      if (x < 1) cuadro.current = requestAnimationFrame(paso);
    };
    cuadro.current = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro.current);
  }, [animar]);

  return (
    <div className="relative mx-auto w-full select-none overflow-hidden rounded-xl bg-ink" style={{ aspectRatio: proporcion, maxWidth: `calc(${alto} * ${proporcion})` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión */}
      <img src={despues} alt={`${zona}, después`} draggable={false} className="absolute inset-0 size-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión */}
      <img
        src={antes}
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
      <span className="pointer-events-none absolute right-3 top-3 rounded-md bg-brand px-2 py-1 text-xs font-bold text-white">{etiquetaDespues}</span>
      <input
        type="range"
        min={0}
        max={100}
        step="any"
        value={corte}
        onChange={(e) => {
          cancelAnimationFrame(cuadro.current);
          setCorte(Number(e.target.value));
        }}
        aria-label={`Comparar antes y después de ${zona}`}
        className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
      />
    </div>
  );
}

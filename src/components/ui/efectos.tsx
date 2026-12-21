"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Efectos sutiles al estilo de React Bits, escritos aquí (sin dependencias):
 * - Spotlight: un halo de luz sigue al cursor dentro de la tarjeta.
 * - ContarHasta: los números suben desde 0 al aparecer en pantalla.
 * Ambos se apagan con "reducir movimiento" del sistema.
 */

export function Spotlight({ children, className = "", color = "rgb(14 124 140 / 0.1)" }: { children: React.ReactNode; className?: string; color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      className={`group/spot relative isolate overflow-hidden ${className}`}
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        ref.current!.style.setProperty("--x", `${e.clientX - r.left}px`);
        ref.current!.style.setProperty("--y", `${e.clientY - r.top}px`);
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100 motion-reduce:hidden"
        style={{ background: `radial-gradient(260px circle at var(--x, 50%) var(--y, 50%), ${color}, transparent 70%)` }}
      />
      {children}
    </div>
  );
}

const reduce = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ContarHasta({ valor, formato = (n) => n.toLocaleString("es-CO"), duracion = 900 }: { valor: number; formato?: (n: number) => string; duracion?: number }) {
  const [n, setN] = useState(valor);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reduce() || !ref.current) return;
    let raf = 0;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      obs.disconnect();
      const t0 = performance.now();
      const paso = (t: number) => {
        const p = Math.min(1, (t - t0) / duracion);
        setN(Math.round(valor * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(paso);
      };
      raf = requestAnimationFrame(paso);
    });
    obs.observe(ref.current);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [valor, duracion]);
  return (
    <span ref={ref} className="tabular-nums">
      {formato(n)}
    </span>
  );
}
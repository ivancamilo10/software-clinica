"use client";

import { useState } from "react";

/** Colores de series, en orden fijo y validados para daltonismo sobre fondo blanco. */
export const SERIE = ["#8a3a62", "#2a86c4", "#d9653f"] as const;

type Serie = { k: string; nombre: string; color: string };

/** Columnas apiladas por día. Al pasar o enfocar una columna se lee el detalle; debajo hay tabla con los mismos datos. */
export function Columnas({ datos, series, etiqueta, formato = "numero" }: { datos: { x: string; titulo: string; v: Record<string, number> }[]; series: Serie[]; etiqueta: string; formato?: "numero" | "usd" }) {
  const [i, setI] = useState<number | null>(null);
  const fmt = (n: number) => (formato === "usd" ? `US$ ${n.toLocaleString("es-CO", { maximumFractionDigits: 4 })}` : n.toLocaleString("es-CO"));
  const total = (d: (typeof datos)[number]) => series.reduce((a, s) => a + (d.v[s.k] ?? 0), 0);
  const max = Math.max(...datos.map(total), formato === "usd" ? 0.0001 : 1);
  const paso = Math.max(1, Math.ceil(datos.length / 10));
  const activo = i === null ? null : datos[i];
  return (
    <figure aria-label={etiqueta}>
      {series.length > 1 && (
        <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
          {series.map((s) => (
            <span key={s.k} className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-sm" style={{ background: s.color }} /> {s.nombre}
            </span>
          ))}
        </figcaption>
      )}
      <div className="relative">
        <div className="flex h-52 items-stretch border-b border-line" onMouseLeave={() => setI(null)}>
          {datos.map((d, n) => (
            <button key={d.x} type="button" onMouseEnter={() => setI(n)} onFocus={() => setI(n)} onBlur={() => setI(null)} aria-label={`${d.titulo}: ${series.map((s) => `${s.nombre} ${fmt(d.v[s.k] ?? 0)}`).join(", ")}`} className={`flex min-w-0 flex-1 cursor-default flex-col-reverse items-center gap-0.5 ${i === n ? "bg-well" : ""}`}>
              {series.map((s, k) => {
                const v = d.v[s.k] ?? 0;
                const ultima = series.slice(k + 1).every((z) => !d.v[z.k]);
                return v ? <span key={s.k} className={`w-3/5 max-w-6 ${ultima ? "rounded-t" : ""}`} style={{ height: `${(v / max) * 94}%`, background: s.color }} /> : null;
              })}
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute left-0 top-0 text-xs text-muted">{fmt(max)}</span>
        {activo && i !== null && (
          <div className="flotante pointer-events-none absolute top-2 z-10 w-max px-3 py-2 text-[13px]" style={i < datos.length / 2 ? { left: `${((i + 1) / datos.length) * 100}%` } : { right: `${((datos.length - i) / datos.length) * 100}%` }}>
            <p className="font-semibold">{activo.titulo}</p>
            {series.map((s) => (
              <p key={s.k} className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span className="size-2.5 rounded-sm" style={{ background: s.color }} /> {s.nombre}
                </span>
                <b className="font-semibold tabular-nums">{fmt(activo.v[s.k] ?? 0)}</b>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1 flex text-xs text-muted" aria-hidden>
        {datos.map((d, n) => (
          <span key={d.x} className="min-w-0 flex-1 whitespace-nowrap text-center">
            {n % paso === 0 ? d.x : ""}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-[13px] font-semibold text-brand">Ver como tabla</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-4 font-medium">Día</th>
                {series.map((s) => (
                  <th key={s.k} className="py-1 pr-4 text-right font-medium">
                    {s.nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {datos.map((d) => (
                <tr key={d.x} className="border-t border-line">
                  <td className="py-1 pr-4">{d.titulo}</td>
                  {series.map((s) => (
                    <td key={s.k} className="py-1 pr-4 text-right">
                      {fmt(d.v[s.k] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Barras horizontales de una sola medida, con el valor al final. */
export function Barras({ datos, max }: { datos: { nombre: string; v: number; texto: string; sub?: string }[]; max?: number }) {
  const tope = max ?? Math.max(...datos.map((d) => d.v), 0.000001);
  return (
    <ul className="space-y-3">
      {datos.map((d) => (
        <li key={d.nombre} title={d.sub ? `${d.nombre}: ${d.texto}, ${d.sub}` : `${d.nombre}: ${d.texto}`}>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="truncate">{d.nombre}</span>
            <b className="shrink-0 font-semibold tabular-nums">{d.texto}</b>
          </div>
          <div className="mt-1 h-2.5">
            <div className="h-full rounded-r" style={{ width: `${Math.max(0.5, (d.v / tope) * 100)}%`, background: SERIE[0] }} />
          </div>
          {d.sub && <p className="mt-0.5 text-[13px] text-muted">{d.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

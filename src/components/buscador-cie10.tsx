"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CIE10 } from "@/lib/cie10";

export type Dx = { codigo: string; nombre: string };
const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const frecuentes: Dx[] = CIE10.map(([codigo, nombre]) => ({ codigo, nombre }));

/** Sugiere al instante con los frecuentes y completa con el catálogo del servidor. */
function useCie10(q: string) {
  const [remotos, setRemotos] = useState<{ q: string; lista: Dx[] }>({ q: "", lista: [] });
  useEffect(() => {
    if (q.trim().length < 2) return;
    const c = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/cie10?q=${encodeURIComponent(q)}`, { signal: c.signal });
        if (r.ok) setRemotos({ q, lista: ((await r.json()) as { resultados: Dx[] }).resultados });
      } catch {
        /* sin conexión quedan los frecuentes */
      }
    }, 200);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q]);
  if (q.trim().length < 2) return [];
  if (remotos.q === q) return remotos.lista;
  const p = normal(q).split(/\s+/).filter(Boolean);
  return frecuentes.filter((d) => p.every((x) => normal(`${d.codigo} ${d.nombre}`).includes(x))).slice(0, 8);
}

/** Campo con lista de diagnósticos. `mostrar`: qué queda escrito al elegir (el código o el nombre). */
export function CampoCie10({ name, mostrar, valor, onValor, onElegir, ...input }: { name?: string; mostrar: "codigo" | "nombre"; valor: string; onValor: (v: string) => void; onElegir: (d: Dx) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "name">) {
  const [abierto, setAbierto] = useState(false);
  const [i, setI] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const id = useId();
  const lista = useCie10(valor);
  const ver = abierto && lista.length > 0 && !(lista.length === 1 && lista[0][mostrar] === valor);
  const elegir = (d: Dx) => {
    onElegir(d);
    setAbierto(false);
  };
  return (
    <div ref={caja} className="relative" onBlur={(e) => !caja.current?.contains(e.relatedTarget as Node) && setAbierto(false)}>
      <input
        {...input}
        name={name}
        value={valor}
        onChange={(e) => {
          onValor(e.target.value);
          setAbierto(true);
          setI(0);
        }}
        onKeyDown={(e) => {
          if (ver && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setI((x) => Math.max(0, Math.min(lista.length - 1, x + (e.key === "ArrowDown" ? 1 : -1))));
          } else if (ver && e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            elegir(lista[Math.min(i, lista.length - 1)]);
          } else if (e.key === "Escape") setAbierto(false);
          else input.onKeyDown?.(e);
        }}
        role="combobox"
        aria-expanded={ver}
        aria-controls={id}
        aria-autocomplete="list"
        autoComplete="off"
      />
      {ver && (
        <ul id={id} role="listbox" className="flotante absolute left-0 top-full z-40 mt-1 max-h-72 w-[min(30rem,85vw)] overflow-y-auto p-1">
          {lista.map((d, n) => (
            <li
              key={d.codigo}
              role="option"
              aria-selected={n === i}
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(d);
              }}
              onMouseEnter={() => setI(n)}
              className={`flex cursor-pointer gap-3 rounded-md px-3 py-2 text-sm ${n === i ? "bg-brand-50 text-brand" : ""}`}
            >
              <b className="w-14 shrink-0 font-semibold tabular-nums">{d.codigo}</b>
              <span>{d.nombre}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

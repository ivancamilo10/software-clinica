"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Search } from "@/components/iconos";
import { buscarPacientes, type PacienteEncontrado } from "@/lib/buscar-actions";

type Opcion = { clave: string; href: string; nombre: string; detalle: string };
const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/**
 * Búsqueda de pacientes y pantallas siempre a mano (barra superior): resultados mientras escribes,
 * ↑ ↓ para moverse, Enter abre la ficha. Sin resultado elegido, Enter lleva a la lista completa.
 */
export function BusquedaRapida({ pantallas = [] }: { pantallas?: { href: string; label: string }[] }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [encontrados, setEncontrados] = useState<PacienteEncontrado[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [buscando, empezar] = useTransition();
  const ultimo = useRef(0);
  const caja = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const idLista = useId();
  const q = texto.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const n = ++ultimo.current;
    const t = setTimeout(() => {
      empezar(async () => {
        const r = await buscarPacientes(q);
        if (n === ultimo.current) {
          setEncontrados(r);
          setActivo(0);
          setAbierto(true);
        }
      });
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    // Ctrl + K (o "/") en cualquier parte enfoca la búsqueda.
    const atajo = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if ((e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable)) {
        e.preventDefault();
        entrada.current?.focus();
      }
    };
    document.addEventListener("keydown", atajo);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", atajo);
    };
  }, []);

  // Las pantallas salen al instante; los pacientes, cuando responde el servidor.
  const limpio = sinTildes(q);
  const lugares = q.length >= 2 ? pantallas.filter((p) => sinTildes(p.label).split(" ").some((w) => w.startsWith(limpio)) || sinTildes(p.label).startsWith(limpio)).slice(0, 4) : [];
  const resultados: Opcion[] = q.length >= 2 ? [...encontrados.map((p) => ({ clave: `p${p.id}`, href: `/pacientes/${p.id}`, nombre: p.nombre, detalle: `${p.tipoDocumento} ${p.documento}` })), ...lugares.map((l) => ({ clave: l.href, href: l.href, nombre: l.label, detalle: "Pantalla" }))] : [];
  const abrir = (p: Opcion) => {
    setAbierto(false);
    setTexto("");
    router.push(p.href);
  };

  return (
    <div ref={caja} className="relative w-full max-w-md" role="search">
      <label className="flex h-10 items-center gap-2 rounded-xl bg-card pl-3.5 pr-3 shadow-[var(--shadow-soft)] transition focus-within:shadow-[var(--shadow-focus),var(--shadow-soft)]">
        <Search size={15} className="shrink-0 text-faint" aria-hidden />
        <span className="sr-only">Buscar paciente</span>
        <input
          ref={entrada}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={() => resultados.length && setAbierto(true)}
          placeholder="Buscar paciente, cédula o pantalla…"
          autoComplete="off"
          role="combobox"
          aria-expanded={abierto}
          aria-controls={idLista}
          aria-autocomplete="list"
          className="w-full bg-transparent text-sm font-medium outline-none placeholder:font-normal placeholder:text-faint"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setAbierto(true);
              setActivo((a) => Math.min(a + 1, resultados.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActivo((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (abierto && resultados[activo]) abrir(resultados[activo]);
              else if (q) {
                setAbierto(false);
                router.push(`/pacientes?q=${encodeURIComponent(q)}`);
              }
            } else if (e.key === "Escape") {
              setAbierto(false);
            }
          }}
        />
        {buscando ? <LoaderCircle size={15} className="shrink-0 animate-spin text-faint" /> : <kbd className="hidden font-sans shrink-0 rounded bg-well px-1.5 py-0.5 text-[10px] font-semibold text-faint lg:block">Ctrl K</kbd>}
      </label>

      {abierto && q.length >= 2 && (
        <ul id={idLista} role="listbox" className="flotante absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto p-1.5">
          {resultados.map((p, i) => (
            <li
              key={p.clave}
              role="option"
              aria-selected={i === activo}
              onMouseEnter={() => setActivo(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                abrir(p);
              }}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${i === activo ? "bg-brand-50 text-brand" : ""}`}
            >
              <span className="truncate font-semibold">{p.nombre}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">
                {p.detalle}
              </span>
            </li>
          ))}
          {!buscando && resultados.length === 0 && <li className="px-3 py-2 text-sm text-muted">Ningún paciente ni pantalla coincide.</li>}
        </ul>
      )}
    </div>
  );
}

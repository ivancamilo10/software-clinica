"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { LoaderCircle, Search, UserRound, X } from "lucide-react";
import { buscarPacientes, type PacienteEncontrado } from "@/lib/buscar-actions";

/**
 * Campo para elegir un paciente escribiendo su cédula o su nombre.
 * Envía el id en un campo oculto (`name`, por defecto "pacienteId").
 * Teclado: ↑ ↓ para moverse, Enter para elegir, Esc para cerrar.
 */
export function BuscadorPaciente({
  name = "pacienteId",
  inicial = null,
  required = false,
  autoFocus = false,
}: {
  name?: string;
  inicial?: PacienteEncontrado | null;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const [elegido, setElegido] = useState<PacienteEncontrado | null>(inicial);
  const [texto, setTexto] = useState("");
  const [encontrados, setResultados] = useState<PacienteEncontrado[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [buscando, startBuscar] = useTransition();
  const ultimo = useRef(0);
  const entrada = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const idLista = useId();

  // Busca 250 ms después de dejar de escribir; descarta respuestas viejas.
  useEffect(() => {
    if (elegido) return;
    const q = texto.trim();
    if (q.length < 2) return;
    const n = ++ultimo.current;
    const t = setTimeout(() => {
      startBuscar(async () => {
        const r = await buscarPacientes(q);
        if (n === ultimo.current) {
          setResultados(r);
          setActivo(0);
          setAbierto(true);
        }
      });
    }, 250);
    return () => clearTimeout(t);
  }, [texto, elegido]);

  // Sin paciente elegido, el formulario no se envía (aunque haya texto escrito).
  useEffect(() => {
    entrada.current?.setCustomValidity(required && !elegido ? "Busca y elige un paciente de la lista." : "");
  });

  // Cierra la lista al hacer clic fuera.
  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);

  function elegir(p: PacienteEncontrado) {
    setElegido(p);
    setAbierto(false);
    setTexto("");
  }

  function cambiar() {
    setElegido(null);
    requestAnimationFrame(() => entrada.current?.focus());
  }

  if (elegido)
    return (
      <div className="flex h-10 items-center gap-3 rounded-[10px] bg-brand-50 pl-2 pr-1 shadow-[inset_0_0_0_1px_rgb(11_99_246/0.25)]">
        <input type="hidden" name={name} value={elegido.id} />
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-white text-brand shadow-[var(--shadow-soft)]">
          <UserRound size={14} strokeWidth={1.8} />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{elegido.nombre}</span>
          <span className="block truncate text-[11px] text-muted">
            {elegido.tipoDocumento} {elegido.documento}
          </span>
        </span>
        <button type="button" onClick={cambiar} className="btn-accion h-8 shrink-0" aria-label="Cambiar paciente">
          <X size={13} strokeWidth={1.8} /> Cambiar
        </button>
      </div>
    );

  // Con menos de 2 letras no se muestran resultados viejos.
  const resultados = texto.trim().length >= 2 ? encontrados : [];
  const sinResultados = abierto && !buscando && texto.trim().length >= 2 && resultados.length === 0;

  return (
    <div ref={caja} className="relative">
      <Search size={16} strokeWidth={1.8} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
      <input
        ref={entrada}
        type="search"
        className="input pl-10 pr-10"
        placeholder="Escribe la cédula o el nombre…"
        autoComplete="off"
        autoFocus={autoFocus}
        value={texto}
        required={required}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && resultados[activo] ? `${idLista}-${activo}` : undefined}
        onChange={(e) => setTexto(e.target.value)}
        onFocus={() => resultados.length && setAbierto(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAbierto(true);
            setActivo((a) => Math.min(a + 1, resultados.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActivo((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            // Nunca envía el formulario desde aquí: elige el resaltado si hay lista.
            e.preventDefault();
            if (abierto && resultados[activo]) elegir(resultados[activo]);
          } else if (e.key === "Escape") setAbierto(false);
        }}
      />
      {buscando && <LoaderCircle size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-faint" />}

      {abierto && (resultados.length > 0 || sinResultados) && (
        <ul id={idLista} role="listbox" className="flotante absolute left-0 right-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto p-1.5">
          {resultados.map((p, i) => (
            <li
              key={p.id}
              id={`${idLista}-${i}`}
              role="option"
              aria-selected={i === activo}
              onMouseEnter={() => setActivo(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(p);
              }}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${i === activo ? "bg-brand-50 text-brand" : ""}`}
            >
              <span className="truncate font-semibold">{p.nombre}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">
                {p.tipoDocumento} {p.documento}
              </span>
            </li>
          ))}
          {sinResultados && <li className="px-3 py-2 text-sm text-muted">Ningún paciente coincide. Regístralo en Pacientes → Nuevo paciente.</li>}
        </ul>
      )}
    </div>
  );
}
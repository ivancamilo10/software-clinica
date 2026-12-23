"use client";

/** Desplegable de filtro: al cambiar envía su formulario. Sin JavaScript queda el botón «Aplicar». */
export function SelectAuto({ name, etiqueta, valor, opciones }: { name: string; etiqueta: string; valor: string; opciones: [string, string][] }) {
  return (
    <>
      <select key={valor} name={name} aria-label={etiqueta} defaultValue={valor} onChange={(e) => e.currentTarget.form?.requestSubmit()} className="input h-10 w-auto max-w-64 shrink-0">
        {opciones.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <noscript>
        <button className="btn-accion">Aplicar</button>
      </noscript>
    </>
  );
}

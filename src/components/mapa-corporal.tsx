"use client";

import { useState } from "react";
import { ZONAS } from "@/lib/dermatologia-zonas";

/** Mapa corporal (frente y espalda). Si recibe `nombre`, deja elegir la zona y la envía en el formulario. */
export function MapaCorporal({ conteo, nombre, inicial = "" }: { conteo: Record<string, number>; nombre?: string; inicial?: string }) {
  const [sel, setSel] = useState(inicial);
  const elegible = !!nombre;

  const vista = (cual: "frente" | "espalda") => (
    <figure className="text-center">
      <svg viewBox="0 0 200 420" className="mx-auto h-72 w-auto" role="group" aria-label={cual === "frente" ? "Vista de frente" : "Vista de espalda"}>
        {ZONAS.filter((z) => z.vista === cual || z.vista === "ambas").map((z) => {
          const n = conteo[z.k] ?? 0;
          const activa = sel === z.k;
          return (
            <g key={z.k}>
              <ellipse
                cx={z.cx}
                cy={z.cy}
                rx={z.rx}
                ry={z.ry}
                className={`${activa ? "fill-[#0f62fe]" : n ? "fill-[#a9caff]" : "fill-[#f1f5f9]"} stroke-[#94a3b8] ${elegible ? "cursor-pointer hover:fill-[#6ea4ff]" : ""}`}
                strokeWidth={1.5}
                onClick={elegible ? () => setSel(z.k) : undefined}
                role={elegible ? "button" : undefined}
                aria-label={elegible ? `${z.l}${n ? ` (${n} lesiones)` : ""}` : undefined}
                aria-pressed={elegible ? activa : undefined}
                tabIndex={elegible ? 0 : undefined}
                onKeyDown={elegible ? (e) => (e.key === "Enter" || e.key === " ") && setSel(z.k) : undefined}
              >
                <title>{z.l}</title>
              </ellipse>
              {n > 0 && (
                <circle cx={z.cx} cy={z.cy} r={7} className="pointer-events-none fill-[#c0304a]">
                  <title>{`${n} lesión(es)`}</title>
                </circle>
              )}
              {n > 0 && (
                <text x={z.cx} y={z.cy + 3.5} textAnchor="middle" className="pointer-events-none fill-white text-[9px] font-bold">
                  {n}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs text-muted">{cual === "frente" ? "Frente" : "Espalda"}</figcaption>
    </figure>
  );

  return (
    <div>
      <div className="flex flex-wrap justify-center gap-6">
        {vista("frente")}
        {vista("espalda")}
      </div>
      {nombre && (
        <label className="mt-3 block">
          <span className="label">Zona del cuerpo: toca el mapa o elige de la lista</span>
          <select name={nombre} value={sel} onChange={(e) => setSel(e.target.value)} className="input mt-1">
            <option value="">Elige la zona</option>
            {ZONAS.map((z) => (
              <option key={z.k} value={z.k}>
                {z.l}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

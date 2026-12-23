"use client";

import Link from "next/link";
import { useState } from "react";
import { Search } from "@/components/iconos";
import type { Pregunta } from "@/lib/ayuda";
import type { Guia } from "@/lib/guias";

const plano = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Busca a la vez en las preguntas frecuentes y en las guías de cada pantalla. */
export function BuscadorAyuda({ preguntas, guias }: { preguntas: Pregunta[]; guias: { ruta: string; g: Guia }[] }) {
  const [q, setQ] = useState("");
  const palabras = plano(q).split(/\s+/).filter((x) => x.length > 2);
  const coincide = (t: string) => palabras.every((p) => plano(t).includes(p));
  const ps = preguntas.filter((x) => coincide(`${x.tema} ${x.p} ${x.r}`));
  const gs = guias.filter(({ g }) => coincide(`${g.titulo} ${g.para} ${g.pasos.join(" ")}`));
  const temas = [...new Set(ps.map((x) => x.tema))];
  return (
    <div className="space-y-8">
      <label className="relative block">
        <span className="sr-only">Buscar en la ayuda</span>
        <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribe tu duda, por ejemplo: registrar un pago" className="input h-14 pl-12 text-base" />
      </label>
      {!ps.length && !gs.length && <p className="rounded-lg bg-well px-4 py-3 text-sm">No encontramos «{q}». Cuéntanos qué necesitas en «Pedir ayuda».</p>}
      {temas.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Preguntas frecuentes</h2>
          <div className="space-y-5">
            {temas.map((t) => (
              <div key={t}>
                <h3 className="mb-1 text-sm font-semibold text-acento-700">{t}</h3>
                <div className="card divide-y divide-line px-4">
                  {ps
                    .filter((x) => x.tema === t)
                    .map((x) => (
                      <details key={x.p} className="group py-3">
                        <summary className="cursor-pointer font-semibold hover:text-brand">{x.p}</summary>
                        <p className="mt-2 max-w-prose text-[15px] text-muted">{x.r}</p>
                        {x.href && (
                          <Link href={x.href} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                            {x.ver}
                          </Link>
                        )}
                      </details>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {gs.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Cómo usar cada pantalla</h2>
          <div className="card divide-y divide-line px-4">
            {gs.map(({ ruta, g }) => (
              <details key={ruta} className="py-3">
                <summary className="cursor-pointer font-semibold hover:text-brand">{g.titulo}</summary>
                <p className="mt-2 text-[15px] text-muted">{g.para}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
                  {g.pasos.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ol>
                {!ruta.endsWith("/") && (
                  <Link href={ruta} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                    Abrir esta pantalla
                  </Link>
                )}
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "@/components/iconos";
import { MarcoComparador } from "@/components/marco-comparador";

export type CasoGaleria = { pacienteId: number; paciente: string; zona: string; tiempo: string; antesId: number; despuesId: number; fechas: string };

/** Los antes y después de todos los pacientes. Al tocar uno se abre grande, para deslizar la línea y pasar al siguiente. */
export function Galeria({ casos }: { casos: CasoGaleria[] }) {
  const [abierto, setAbierto] = useState<number | null>(null);
  return (
    <>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
        {casos.map((c, i) => (
          <li key={c.despuesId}>
            <button type="button" onClick={() => setAbierto(i)} aria-label={`Comparar ${c.zona} de ${c.paciente}`} className="group block w-full cursor-pointer text-left">
              <span className="relative grid aspect-[4/3] grid-cols-2 gap-0.5 overflow-hidden rounded-xl bg-well">
                {[c.antesId, c.despuesId].map((f, lado) => (
                  <span key={f} className="relative min-h-0 min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión */}
                    <img src={`/api/fotos/${f}?m=1`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    <span className={`absolute left-2 top-2 rounded-md px-2 py-1 text-xs font-bold text-white ${lado ? "bg-brand" : "bg-ink/75"}`}>{lado ? "Después" : "Antes"}</span>
                  </span>
                ))}
              </span>
              <span className="mt-3 block break-words font-semibold group-hover:text-brand">{c.paciente}</span>
              <span className="block text-sm text-muted">
                {c.zona}, {c.tiempo}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {abierto !== null && casos[abierto] && <Caso c={casos[abierto]} varios={casos.length > 1} mover={(d) => setAbierto((abierto + d + casos.length) % casos.length)} cerrar={() => setAbierto(null)} />}
    </>
  );
}

function Caso({ c, varios, mover, cerrar }: { c: CasoGaleria; varios: boolean; mover: (d: number) => void; cerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="caso-galeria"
      onClose={cerrar}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      onKeyDown={(e) => {
        if (!varios || e.target instanceof HTMLInputElement) return; // en la foto, las flechas mueven la línea
        if (e.key === "ArrowRight") mover(1);
        if (e.key === "ArrowLeft") mover(-1);
      }}
      className="m-auto max-h-[96dvh] w-[min(60rem,96vw)] max-w-none overflow-y-auto rounded-2xl bg-white p-0 backdrop:bg-ink/60"
    >
      <div className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0" aria-live="polite">
            <h2 id="caso-galeria" className="section-title break-words">
              {c.paciente}
            </h2>
            <p className="text-sm text-muted">
              {c.zona}, {c.tiempo}. {c.fechas}
            </p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Cerrar" className="btn-circle shrink-0">
            <X size={18} />
          </button>
        </div>
        <MarcoComparador key={c.despuesId} antes={`/api/fotos/${c.antesId}`} despues={`/api/fotos/${c.despuesId}`} zona={c.zona} alto="62dvh" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={`/pacientes/${c.pacienteId}/fotos`} className="btn-ghost">
            Ver todas sus fotos
          </Link>
          {varios && (
            <div className="flex gap-2">
              <button type="button" onClick={() => mover(-1)} aria-label="Caso anterior" className="btn-circle">
                <ChevronLeft size={18} />
              </button>
              <button type="button" onClick={() => mover(1)} aria-label="Caso siguiente" className="btn-circle">
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

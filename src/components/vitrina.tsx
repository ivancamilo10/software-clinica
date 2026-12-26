"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Play, X } from "@/components/iconos";
import { MarcoComparador } from "@/components/marco-comparador";
import { quitarDeVitrina } from "@/lib/vitrina-actions";
import type { CasoVitrina } from "@/lib/vitrina";

type Caso = CasoVitrina & { tiempo: string };

/** Rejilla de casos y presentación a pantalla completa, pensada para mostrarla en un iPad durante la consulta. */
export function Vitrina({ casos }: { casos: Caso[] }) {
  const [abierto, setAbierto] = useState<number | null>(null);
  return (
    <>
      <button type="button" className="btn-primary mb-6" onClick={() => setAbierto(0)}>
        <Play size={16} /> Presentar en pantalla completa
      </button>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
        {casos.map((c, i) => (
          <li key={c.id}>
            <button type="button" onClick={() => setAbierto(i)} aria-label={`Presentar ${c.titulo}`} className="grid aspect-[4/3] w-full cursor-pointer grid-cols-2 gap-0.5 overflow-hidden rounded-xl bg-white">
              {[c.antesId, c.despuesId].map((f) => (
                // eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión
                <img key={f} src={`/api/fotos/${f}?m=1`} alt="" loading="lazy" className="size-full object-cover" />
              ))}
            </button>
            <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-32 flex-1 break-words">
                <h2 className="font-semibold">{c.titulo}</h2>
                <p className="text-sm text-muted">{c.tiempo}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link href={`/pacientes/${c.pacienteId}/fotos`} className="btn-accion">
                  Ver galería
                </Link>
                <form action={quitarDeVitrina}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="btn-accion">Quitar</button>
                </form>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {abierto !== null && casos[abierto] && <Presentacion casos={casos} i={abierto} ir={setAbierto} />}
    </>
  );
}

function Presentacion({ casos, i, ir }: { casos: Caso[]; i: number; ir: (n: number | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const toque = useRef<number | null>(null);
  const c = casos[i];
  const mover = useCallback((d: number) => ir((i + d + casos.length) % casos.length), [i, ir, casos.length]);

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    d?.requestFullscreen?.().catch(() => {}); // el iPhone no lo permite: igual ocupa toda la ventana
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Presentación de resultados"
      onClose={() => ir(null)}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        if (e.key === "ArrowRight") mover(1);
        if (e.key === "ArrowLeft") mover(-1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink text-white open:flex open:flex-col"
    >
      <div className="flex items-center justify-between px-5 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
        <Image src="/logo.png" alt="Dra. Angélica Gnecco" width={600} height={459} className="h-16 w-auto sm:h-20" />
        <button type="button" onClick={() => ref.current?.close()} aria-label="Cerrar presentación" className="grid size-12 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <X size={22} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-4 sm:px-8">
        <MarcoComparador key={c.id} antes={`/api/fotos/${c.antesId}`} despues={`/api/fotos/${c.despuesId}`} zona={c.titulo} animar alto="64dvh" />
      </div>
      <div
        className="flex items-center justify-between gap-4 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 sm:px-8"
        onTouchStart={(e) => (toque.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const d = e.changedTouches[0].clientX - (toque.current ?? 0);
          if (Math.abs(d) > 60) mover(d < 0 ? 1 : -1);
        }}
      >
        <Flecha etiqueta="Anterior" oculta={casos.length < 2} onClick={() => mover(-1)}>
          <ChevronLeft size={26} />
        </Flecha>
        <div className="min-w-0 text-center" aria-live="polite">
          <p className="text-2xl font-semibold sm:text-3xl">{c.titulo}</p>
          <p className="mt-1 text-white/75">{c.tiempo} entre una foto y la otra. Los resultados varían en cada persona.</p>
        </div>
        <Flecha etiqueta="Siguiente" oculta={casos.length < 2} onClick={() => mover(1)}>
          <ChevronRight size={26} />
        </Flecha>
      </div>
    </dialog>
  );
}

function Flecha({ etiqueta, oculta, onClick, children }: { etiqueta: string; oculta: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={etiqueta} className={`grid size-14 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20 ${oculta ? "invisible" : ""}`}>
      {children}
    </button>
  );
}

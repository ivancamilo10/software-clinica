"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BookOpen, X } from "lucide-react";
import { guiaDe } from "@/lib/guias";

const CLAVE = "guias-vistas";
const leer = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? "[]") as string[];
  } catch {
    return [];
  }
};

/** Botón «Guía»: explica la pantalla en la que estás. Un punto avisa que todavía no la has leído. */
export function GuiaPantalla() {
  const ruta = usePathname();
  const guia = guiaDe(ruta);
  const [abierta, setAbierta] = useState<string | null>(null); // ruta para la que se abrió: al navegar se cierra sola
  const [vistas, setVistas] = useState<string[] | null>(null);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setVistas(leer()), 0);
    return () => clearTimeout(t);
  }, []);
  const ver = abierta === ruta;
  useEffect(() => {
    if (!ver) return;
    const cerrar = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !caja.current?.contains(e.target as Node)) setAbierta(null);
    };
    document.addEventListener("mousedown", cerrar);
    document.addEventListener("keydown", cerrar);
    return () => {
      document.removeEventListener("mousedown", cerrar);
      document.removeEventListener("keydown", cerrar);
    };
  }, [ver]);

  if (!guia) return null;
  const nueva = vistas !== null && !vistas.includes(guia.titulo);
  const alternar = () => {
    setAbierta(ver ? null : ruta);
    if (nueva) {
      const v = [...leer(), guia.titulo];
      localStorage.setItem(CLAVE, JSON.stringify(v));
      setVistas(v);
    }
  };

  return (
    <div ref={caja} className="relative">
      <button type="button" onClick={alternar} aria-expanded={ver} className="relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-card px-3 text-sm font-semibold shadow-[var(--shadow-soft)] transition-colors hover:text-brand">
        <BookOpen size={17} strokeWidth={1.7} />
        <span className="hidden lg:inline">Guía</span>
        <span className="sr-only lg:hidden">Guía de esta pantalla</span>
        {nueva && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-oro-claro ring-2 ring-canvas" title="Aún no has leído esta guía" />}
      </button>
      {ver && (
        <section aria-label={`Guía: ${guia.titulo}`} className="flotante fixed inset-x-4 top-20 z-50 p-5 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold">{guia.titulo}</h2>
            <button type="button" onClick={() => setAbierta(null)} className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-well" aria-label="Cerrar guía">
              <X size={16} />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">{guia.para}</p>
          <ol className="mt-4 space-y-3">
            {guia.pasos.map((p, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-snug">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-semibold text-brand">{i + 1}</span>
                {p}
              </li>
            ))}
          </ol>
          {guia.consejo && <p className="mt-4 rounded-lg bg-oro-50 px-3 py-2.5 text-sm">{guia.consejo}</p>}
          <Link href="/guia" className="mt-4 inline-block text-sm font-semibold text-brand hover:underline">
            Ver la guía completa
          </Link>
        </section>
      )}
    </div>
  );
}

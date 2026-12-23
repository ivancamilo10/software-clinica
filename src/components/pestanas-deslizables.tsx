"use client";

import { useEffect, useRef } from "react";

/** En celular y iPad las pestañas no caben todas: deja a la vista la que está abierta. */
export function PestanasDeslizables({ children }: { children: React.ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const n = nav.current;
    const activa = n?.querySelector<HTMLElement>("[aria-current=page]");
    if (n && activa) n.scrollLeft = activa.offsetLeft - n.offsetLeft - (n.clientWidth - activa.offsetWidth) / 2;
  }, []);
  return (
    <nav ref={nav} aria-label="Secciones del paciente" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 [scrollbar-width:none] print:hidden">
      {children}
    </nav>
  );
}

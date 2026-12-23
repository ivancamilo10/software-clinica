"use client";

import { useTransition } from "react";
import { marcarContacto } from "@/lib/recuperar-actions";

/** Abre el chat con el mensaje escrito y deja anotado que ya se le escribió. */
export function EscribirPaciente({ id, href }: { id: number; href: string }) {
  const [, iniciar] = useTransition();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn-primary" onClick={() => iniciar(() => marcarContacto(id, "escrito"))}>
      Escribirle
    </a>
  );
}

export function MarcarPaciente({ id, tipo, children }: { id: number; tipo: "no_escribir" | "incluir"; children: React.ReactNode }) {
  const [ocupado, iniciar] = useTransition();
  return (
    <button type="button" disabled={ocupado} className="btn-accion" onClick={() => iniciar(() => marcarContacto(id, tipo))}>
      {children}
    </button>
  );
}

"use client";

import { useTransition } from "react";
import { marcarOferta, quitarEspera } from "@/lib/huecos-actions";

/** Abre el chat con el mensaje escrito y deja anotado que se le ofreció esa hora. */
export function OfrecerHueco({ turnoId, pacienteId, href, otraVez }: { turnoId: number; pacienteId: number; href: string; otraVez: boolean }) {
  const [, iniciar] = useTransition();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={otraVez ? "btn-accion" : "btn-primary"} onClick={() => iniciar(() => marcarOferta(turnoId, pacienteId, "escrito"))}>
      {otraVez ? "Escribirle otra vez" : "Escribirle"}
    </a>
  );
}

export function NoLeSirve({ turnoId, pacienteId }: { turnoId: number; pacienteId: number }) {
  const [ocupado, iniciar] = useTransition();
  return (
    <button type="button" disabled={ocupado} className="btn-accion" onClick={() => iniciar(() => marcarOferta(turnoId, pacienteId, "no"))}>
      No le sirve
    </button>
  );
}

export function QuitarEspera({ id, nombre }: { id: number; nombre: string }) {
  const [ocupado, iniciar] = useTransition();
  return (
    <button type="button" disabled={ocupado} className="btn-accion" aria-label={`Quitar a ${nombre} de la lista`} onClick={() => iniciar(() => quitarEspera(id))}>
      Quitar
    </button>
  );
}

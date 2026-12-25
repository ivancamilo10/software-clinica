"use client";

import { useTransition } from "react";
import { marcarSeguimiento } from "@/lib/seguimiento-actions";

/** Abre el chat o la llamada y pasa a la persona a «Falta su respuesta». */
export function ContactarSeguimiento({ turnoId, dia, href, children, principal }: { turnoId: number; dia: number; href: string; children: React.ReactNode; principal?: boolean }) {
  const [, iniciar] = useTransition();
  return (
    <a href={href} {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })} className={principal ? "btn-primary" : "btn-accion"} onClick={() => iniciar(() => marcarSeguimiento(turnoId, dia))}>
      {children}
    </a>
  );
}

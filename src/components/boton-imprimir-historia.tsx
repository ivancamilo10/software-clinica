"use client";

import { useState } from "react";
import { Printer } from "@/components/iconos";

/** Imprimir abre el PDF de la historia, sin la dirección web que agrega el navegador. La ruta deja el rastro en la auditoría. */
export function BotonImprimirHistoria({ pacienteId }: { pacienteId: number }) {
  const [destinatario, setDestinatario] = useState("");
  const pdf = `/pacientes/${pacienteId}/historia/pdf?para=${encodeURIComponent(destinatario)}`;
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <input
        value={destinatario}
        onChange={(e) => setDestinatario(e.target.value)}
        maxLength={160}
        aria-label="Copia para"
        placeholder="Copia para (paciente, juzgado…)"
        className="input w-64"
      />
      <a href={`${pdf}&ver=1`} target="_blank" rel="noopener" className="btn-primary">
        <Printer size={16} /> Imprimir
      </a>
      <a href={pdf} className="btn-ghost">
        Descargar PDF
      </a>
    </div>
  );
}

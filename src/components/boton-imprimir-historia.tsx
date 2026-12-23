"use client";

import { useState, useTransition } from "react";
import { Printer } from "lucide-react";
import { registrarImpresionHC } from "@/lib/hc-actions";

/** Imprimir la historia deja rastro en la auditoría antes de abrir el diálogo de impresión. */
export function BotonImprimirHistoria({ pacienteId }: { pacienteId: number }) {
  const [destinatario, setDestinatario] = useState("");
  const [pendiente, iniciar] = useTransition();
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
      <button
        type="button"
        className="btn-primary"
        disabled={pendiente}
        onClick={() =>
          iniciar(async () => {
            await registrarImpresionHC(pacienteId, destinatario);
            window.print();
          })
        }
      >
        <Printer size={16} strokeWidth={1.8} /> Imprimir o guardar PDF
      </button>
      <a href={`/pacientes/${pacienteId}/historia/pdf?para=${encodeURIComponent(destinatario)}`} className="btn-ghost">
        Descargar PDF
      </a>
    </div>
  );
}
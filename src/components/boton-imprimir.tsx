"use client";

import { Printer } from "@/components/iconos";

export function BotonImprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary print:hidden">
      <Printer size={16} /> Imprimir o guardar PDF
    </button>
  );
}

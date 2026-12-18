"use client";

import { Printer } from "lucide-react";

export function BotonImprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary print:hidden">
      <Printer size={16} strokeWidth={1.8} /> Imprimir o guardar PDF
    </button>
  );
}

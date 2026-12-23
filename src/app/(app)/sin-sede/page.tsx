import type { Metadata } from "next";
import { Building2 } from "@/components/iconos";

export const metadata: Metadata = { title: "Sin sede asignada" };

export default function SinSedePage() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="card max-w-md p-8 text-center">
        <span className="icon-tile mx-auto" data-tone="brand">
          <Building2 size={20} />
        </span>
        <h1 className="mt-4 text-xl font-semibold">No tienes una sede asignada</h1>
        <p className="mt-2 text-sm text-muted">
          Agenda, caja y panel trabajan dentro de una sede. Pídele al administrador que te asigne al menos una en <b>Usuarios</b>.
        </p>
      </div>
    </div>
  );
}

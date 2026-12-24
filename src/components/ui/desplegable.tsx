import { Plus } from "@/components/iconos";

/** Formulario guardado tras un botón: la pantalla muestra primero lo que ya existe. */
export function Desplegable({ titulo, abierto, children }: { titulo: string; abierto?: boolean; children: React.ReactNode }) {
  return (
    <details className="group" open={abierto}>
      <summary className="btn-ghost w-full list-none [&::-webkit-details-marker]:hidden">
        <Plus size={18} className="text-brand transition group-open:rotate-45" />
        {titulo}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
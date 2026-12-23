"use client";

import { startTransition, useActionState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { ActionState } from "@/lib/action-state";

/**
 * Botón "Editar" que despliega su formulario en un panel flotante.
 * Al guardar con éxito, el ActionForm de adentro cierra el panel solo.
 */
export function Editar({ children, titulo, ancho = "w-80", etiqueta = "Editar" }: { children: React.ReactNode; titulo: string; ancho?: string; etiqueta?: string }) {
  return (
    <details className="relative">
      <summary className="btn-accion list-none [&::-webkit-details-marker]:hidden" title={titulo}>
        <Pencil size={13} strokeWidth={1.8} /> {etiqueta}
      </summary>
      <div className={`absolute right-0 z-30 mt-2 ${ancho} max-w-[calc(100vw-2rem)] rounded-xl bg-card p-4 text-left shadow-[var(--shadow-float)]`}>
        <p className="mb-3 text-sm font-semibold">{titulo}</p>
        {children}
      </div>
    </details>
  );
}

/**
 * Botón "Eliminar" con confirmación. La acción decide si se puede: si el registro ya tiene
 * historia (turnos, pagos, consultas…), responde con el motivo y se muestra aquí mismo.
 */
export function Eliminar({
  action,
  id,
  nombre,
  aviso = "Esta acción no se puede deshacer.",
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  id: number;
  nombre: string;
  aviso?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        if (!window.confirm(`¿Eliminar ${nombre}?\n\n${aviso}`)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className="relative"
    >
      <input type="hidden" name="id" value={id} />
      <button className="btn-accion hover:!text-danger" disabled={pending} title={`Eliminar ${nombre}`}>
        <Trash2 size={13} strokeWidth={1.8} /> {pending ? "Eliminando…" : "Eliminar"}
      </button>
      {state.error && (
        <p role="alert" className="absolute right-0 top-full z-30 mt-1 w-64 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-danger shadow-[var(--shadow-soft)]">
          {state.error}
        </p>
      )}
    </form>
  );
}

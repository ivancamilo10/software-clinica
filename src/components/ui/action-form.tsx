"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "@/components/iconos";
import type { ActionState } from "@/lib/action-state";

const Pendiente = createContext(false);

/**
 * Formulario que muestra el error devuelto por la Server Action.
 *
 * React 19 vacía el formulario al terminar una acción. Si hubo un error, eso obliga a llenarlo
 * de nuevo; por eso el envío se hace desde onSubmit (que no vacía el formulario) y se conserva
 * `action` para que funcione aun sin JavaScript.
 */
export function ActionForm({
  action,
  children,
  className = "",
  limpiar = false,
  exito,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  /** Vacía el formulario al guardar (altas repetidas: evita registrar dos veces lo mismo). */
  limpiar?: boolean;
  /** Mensaje al terminar bien (si la acción no lleva a otra página). */
  exito?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  const ref = useRef<HTMLFormElement>(null);
  const [inicial] = useState(state);
  // Guardado con éxito dentro de un panel "Editar" → se cierra el panel.
  useEffect(() => {
    if (state === inicial || state.error) return;
    if (!exito) ref.current?.closest("details")?.removeAttribute("open"); // con mensaje de éxito el panel queda abierto para leerlo
    if (limpiar) ref.current?.reset();
  }, [state, limpiar, inicial, exito]);
  return (
    <form
      ref={ref}
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
      className={className}
    >
      {state.error && (
        <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-danger">
          {state.error}
        </p>
      )}
      {exito && !pending && !state.error && state !== inicial && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {exito}
        </p>
      )}
      <Pendiente.Provider value={pending}>{children}</Pendiente.Provider>
    </form>
  );
}

export function SubmitButton({ children }: { children: React.ReactNode }) {
  const enContexto = useContext(Pendiente);
  const { pending } = useFormStatus();
  const enviando = enContexto || pending;
  return (
    <button type="submit" className="btn-primary min-w-36" disabled={enviando}>
      {children}
      {enviando && <LoaderCircle size={16} className="animate-spin" />}
    </button>
  );
}

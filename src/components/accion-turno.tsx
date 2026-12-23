"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/action-state";

/** Botón de una acción sobre una cita que puede fallar (enviar algo): dice en el mismo lugar si salió o por qué no. */
export function AccionTurno({ action, turnoId, label, icon }: { action: (p: ActionState, fd: FormData) => Promise<ActionState>; turnoId: number; label: string; icon: React.ReactNode }) {
  const [estado, enviar, pendiente] = useActionState<ActionState & { hecho?: boolean }, FormData>(async (p, fd) => ({ ...(await action(p, fd)), hecho: true }), { error: null });
  return (
    <form action={enviar} className="relative">
      <input type="hidden" name="turnoId" value={turnoId} />
      <button disabled={pendiente} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-muted transition-colors hover:bg-well hover:text-ink disabled:opacity-60">
        {icon} {pendiente ? "Enviando…" : estado.hecho && !estado.error ? "Enviado" : label}
      </button>
      {estado.error && (
        <p role="alert" className="flotante absolute right-0 top-full z-30 mt-1 w-64 px-3 py-2 text-xs text-danger">
          {estado.error}
        </p>
      )}
    </form>
  );
}

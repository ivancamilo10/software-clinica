"use client";

import { useState } from "react";
import { Trash2 } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { eliminarFactura } from "@/lib/fe-actions";

/** Eliminar con confirmación en el mismo lugar. */
export function EliminarFactura({ id, nombre }: { id: number; nombre: string }) {
  const [seguro, setSeguro] = useState(false);
  if (!seguro)
    return (
      <button type="button" className="btn-accion text-danger" aria-label={`Eliminar ${nombre}`} onClick={() => setSeguro(true)}>
        <Trash2 size={15} /> Eliminar
      </button>
    );
  return (
    <ActionForm action={eliminarFactura}>
      <input type="hidden" name="id" value={id} />
      <span className="flex flex-wrap items-center gap-2 text-sm">
        ¿Eliminar?
        <SubmitButton>Sí, eliminar</SubmitButton>
        <button type="button" className="btn-accion" onClick={() => setSeguro(false)}>
          No
        </button>
      </span>
    </ActionForm>
  );
}

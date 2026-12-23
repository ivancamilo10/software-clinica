import { guardarParametros } from "@/lib/config-actions";
import type { ClaveConfig } from "@/lib/configuracion";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

/** Formulario de parámetros del sistema: la acción sabe qué validar por su `clave`. */
export function ConfigForm({ clave, children, boton = "Guardar" }: { clave: ClaveConfig; children: React.ReactNode; boton?: string }) {
  return (
    <ActionForm action={guardarParametros} exito="Guardado." className="space-y-4">
      <input type="hidden" name="clave" value={clave} />
      {children}
      <SubmitButton>{boton}</SubmitButton>
    </ActionForm>
  );
}

export function Casilla({ name, marcada, children }: { name: string; marcada: boolean; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={marcada} className="mt-0.5 size-4" />
      <span>{children}</span>
    </label>
  );
}

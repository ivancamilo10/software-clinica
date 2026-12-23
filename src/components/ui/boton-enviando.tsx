"use client";

import { useFormStatus } from "react-dom";

/** Botón de formulario que muestra que está trabajando y evita el doble envío. */
export function BotonEnviando({ children, enviando, ...p }: { enviando: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button {...p} disabled={pending}>
      {pending ? enviando : children}
    </button>
  );
}

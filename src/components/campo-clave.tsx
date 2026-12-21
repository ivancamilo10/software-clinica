"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Campo de contraseña con botón para mostrarla u ocultarla. */
export function CampoClave({ name = "password", autoComplete = "current-password" }: { name?: string; autoComplete?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} className="input pr-14" required />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted transition hover:text-brand"
      >
        {visible ? <EyeOff size={20} strokeWidth={1.6} /> : <Eye size={20} strokeWidth={1.6} />}
      </button>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock } from "@/components/iconos";

/** Campo de contraseña con botón para mostrarla u ocultarla. */
export function CampoClave({ name = "password", autoComplete = "current-password", conIcono = false }: { name?: string; autoComplete?: string; conIcono?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      {conIcono && <Lock size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />}
      <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} className={conIcono ? "input h-12 pl-12 pr-14" : "input pr-14"} placeholder={conIcono ? "Escribe tu contraseña" : undefined} required />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted transition hover:text-brand"
      >
        {visible ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
}

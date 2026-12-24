"use client";

import { useEffect } from "react";
import { ShieldAlert } from "@/components/iconos";

/** Si una pantalla falla se explica en español y se puede reintentar, en vez del aviso negro del servidor. */
export default function ErrorPantalla({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const codigo = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="card max-w-md p-8 text-center">
        <span className="icon-tile mx-auto" data-tone="brand">
          <ShieldAlert size={18} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">No pudimos cargar esta pantalla</h1>
        <p className="mt-2 text-sm text-muted">Lo que ya guardaste sigue a salvo. Espera unos segundos y vuelve a intentarlo.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => retry()} className="btn-primary">
            Intentar de nuevo
          </button>
          {/* Carga completa: si lo que falló fue el menú, reintentar no basta. */}
          <button type="button" onClick={() => window.location.reload()} className="btn-ghost">
            Recargar la página
          </button>
        </div>
        {codigo && <p className="mt-6 text-sm text-faint">Si se repite, envía este código a soporte: {codigo}</p>}
      </div>
    </div>
  );
}

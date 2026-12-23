"use client";

import { useState } from "react";
import { guardarFirmaProfesional } from "@/lib/config-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { FirmaPad } from "@/components/firma-pad";

/** Firma del profesional: se dibuja o se sube una imagen (se reduce y convierte a PNG en el navegador). */
export function FirmaProfesional({ profesionalId, actual }: { profesionalId: number; actual: string | null }) {
  const [subida, setSubida] = useState<string>();
  const [error, setError] = useState<string>();
  const subir = async (f?: File) => {
    setError(undefined);
    if (!f) return;
    try {
      const img = await createImageBitmap(f);
      const k = Math.min(1, 600 / img.width, 240 / img.height);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      setSubida(c.toDataURL("image/png"));
    } catch {
      setError("No se pudo leer la imagen. Usa un archivo PNG o JPG.");
    }
  };
  return (
    <ActionForm action={guardarFirmaProfesional} className="space-y-3" exito="Firma guardada.">
      <input type="hidden" name="profesionalId" value={profesionalId} />
      {actual && !subida && (
        <div>
          <p className="label mb-1">Firma actual</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          <img src={actual} alt="Firma actual" className="h-20 rounded-lg border border-line bg-white" />
        </div>
      )}
      {subida ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          <img src={subida} alt="Firma elegida" className="h-24 rounded-lg border border-line bg-white" />
          <input type="hidden" name="firma" value={subida} />
          <button type="button" className="btn-accion" onClick={() => setSubida(undefined)}>
            Mejor dibujarla
          </button>
        </>
      ) : (
        <FirmaPad />
      )}
      <label className="block text-sm">
        <span className="label">O sube una imagen de la firma</span>
        <input type="file" accept="image/png,image/jpeg" className="mt-1 block w-full text-sm" onChange={(e) => void subir(e.target.files?.[0])} />
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <SubmitButton>Guardar firma</SubmitButton>
    </ActionForm>
  );
}

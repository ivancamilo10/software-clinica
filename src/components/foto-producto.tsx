"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "@/components/iconos";

const LADO = 480;

/** Recorta al centro y reduce la imagen: pesa poco y se ve igual en la tarjeta de venta. */
async function miniatura(archivo: File) {
  const img = await createImageBitmap(archivo);
  const lado = Math.min(img.width, img.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = Math.min(LADO, lado);
  const ctx = lienzo.getContext("2d")!;
  ctx.fillStyle = "#fff"; // los PNG transparentes no quedan negros
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL("image/jpeg", 0.8);
}

/** Selector de foto de un producto (en el celular ofrece cámara o galería). Envía el campo "foto". */
export function FotoProducto({ actual }: { actual?: string | null }) {
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const vista = nueva || actual;

  useEffect(() => {
    const form = ref.current?.form;
    const limpiar = () => setNueva("");
    form?.addEventListener("reset", limpiar);
    return () => form?.removeEventListener("reset", limpiar);
  }, []);

  return (
    <label className="flex cursor-pointer items-center gap-4 rounded-xl bg-well p-3">
      {vista ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL local, sin optimizador
        <img src={vista} alt="Foto del producto" className="size-20 rounded-lg object-cover" />
      ) : (
        <span className="grid size-20 place-items-center rounded-lg bg-card text-brand">
          <ImagePlus size={26} />
        </span>
      )}
      <span className="min-w-0 text-sm">
        <span className="block font-semibold">{vista ? "Cambiar foto" : "Agregar foto"}</span>
        <span className="block text-xs text-muted">{error ? "No se pudo leer esa imagen. Prueba con una JPG o PNG." : "Desde la cámara o tus archivos."}</span>
      </span>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Foto del producto"
        onChange={async (e) => {
          const archivo = e.target.files?.[0];
          if (!archivo) return;
          try {
            setNueva(await miniatura(archivo));
            setError(false);
          } catch {
            setError(true);
          }
        }}
      />
      <input type="hidden" name="foto" value={nueva} />
    </label>
  );
}
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Trae lo nuevo cada cierto tiempo, sólo con la pestaña a la vista y sin interrumpir a quien está escribiendo. */
export function Refrescar({ segundos }: { segundos: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      const a = document.activeElement;
      const escribiendo = (a instanceof HTMLTextAreaElement || a instanceof HTMLInputElement) && a.value !== "";
      if (document.visibilityState === "visible" && !escribiendo) router.refresh();
    }, segundos * 1000);
    return () => clearInterval(t);
  }, [router, segundos]);
  return null;
}

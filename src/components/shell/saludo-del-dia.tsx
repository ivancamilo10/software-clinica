"use client";

import { useEffect, useRef, useState } from "react";
import { SILENCIO } from "@/components/escuchar";
import { Square } from "@/components/iconos";

/**
 * Cada mañana, al abrir el software, la voz cuenta el día una sola vez. El servidor decide si toca (hora y si ya sonó hoy).
 * Está en el encabezado para que no se corte al cambiar de pantalla.
 */
export function SaludoDelDia() {
  const [habla, setHabla] = useState(false);
  const sonido = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const a = (sonido.current = new Audio());
    let probado = "";
    let ocupado = false;
    let vivo = true;
    const intentar = async () => {
      const dia = new Date().toDateString();
      if (ocupado || probado === dia || document.visibilityState !== "visible") return;
      ocupado = true;
      try {
        // Si el navegador aún no deja sonar, se espera al primer toque sin gastar el saludo.
        a.src = SILENCIO;
        await a.play();
        const r = await fetch("/api/voz", { cache: "no-store" });
        probado = dia;
        if (r.status !== 200 || !vivo) return;
        const url = URL.createObjectURL(await r.blob());
        a.onended = () => {
          URL.revokeObjectURL(url);
          setHabla(false);
        };
        a.src = url;
        await a.play();
        if (vivo) setHabla(true);
        else a.pause();
      } catch {
        // Sin permiso para sonar o sin conexión: se intenta en el próximo toque.
      } finally {
        ocupado = false;
      }
    };
    intentar();
    document.addEventListener("click", intentar);
    document.addEventListener("visibilitychange", intentar);
    return () => {
      vivo = false;
      a.pause();
      document.removeEventListener("click", intentar);
      document.removeEventListener("visibilitychange", intentar);
    };
  }, []);

  if (!habla) return null;
  return (
    <button
      type="button"
      className="btn-ghost"
      aria-label="Parar la voz"
      onClick={() => {
        sonido.current?.pause();
        setHabla(false);
      }}
    >
      <Square size={16} /> <span className="hidden sm:inline">Parar la voz</span>
    </button>
  );
}

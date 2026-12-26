"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LoaderCircle, Play, Square } from "@/components/iconos";

/** Voz en español instalada en el equipo. Las voces del navegador que mandan el texto a internet no se usan. */
const vozLocal = () => {
  const v = speechSynthesis.getVoices().filter((x) => x.localService && x.lang.toLowerCase().startsWith("es"));
  return v.find((x) => /es[-_](co|mx|us|419)/i.test(x.lang)) ?? v[0];
};
const suscribir = (f: () => void) => {
  if (!("speechSynthesis" in window)) return () => {};
  speechSynthesis.addEventListener("voiceschanged", f);
  return () => speechSynthesis.removeEventListener("voiceschanged", f);
};
/** Un instante de silencio: Safari sólo deja sonar después lo que empezó con el toque. */
export const SILENCIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

/** Con `audio`, la voz natural; si falla o no hay, la del equipo. */
export function Escuchar({ texto, audio }: { texto: string; audio?: string }) {
  const hayVoz = useSyncExternalStore(suscribir, () => "speechSynthesis" in window && !!vozLocal(), () => false);
  const [estado, setEstado] = useState<"quieto" | "cargando" | "hablando">("quieto");
  const [fallo, setFallo] = useState(false);
  const sonido = useRef<HTMLAudioElement | null>(null);
  const turno = useRef(0);
  const callar = () => {
    turno.current++;
    sonido.current?.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  };
  useEffect(() => callar, []);
  if (!audio && !hayVoz) return null;

  const conEquipo = () => {
    if (!hayVoz) {
      setFallo(true);
      return setEstado("quieto");
    }
    const m = new SpeechSynthesisUtterance(texto);
    m.voice = vozLocal();
    m.lang = m.voice.lang;
    m.onend = m.onerror = () => setEstado("quieto");
    setEstado("hablando");
    speechSynthesis.speak(m);
  };
  const alternar = async () => {
    callar();
    if (estado !== "quieto") return setEstado("quieto");
    setFallo(false);
    if (!audio) return conEquipo();
    const mio = turno.current;
    const a = (sonido.current ??= new Audio());
    a.src = SILENCIO;
    a.play().catch(() => {});
    setEstado("cargando");
    try {
      const r = await fetch(audio);
      if (r.status !== 200) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      if (mio !== turno.current) return URL.revokeObjectURL(url);
      a.onended = () => {
        URL.revokeObjectURL(url);
        setEstado("quieto");
      };
      a.src = url;
      await a.play();
      setEstado("hablando");
    } catch {
      if (mio === turno.current) conEquipo();
    }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" className="btn-ghost" onClick={alternar}>
        {estado === "cargando" ? <LoaderCircle size={16} className="animate-spin" /> : estado === "hablando" ? <Square size={16} /> : <Play size={16} />} {estado === "cargando" ? "Preparando la voz" : estado === "hablando" ? "Parar" : "Escuchar"}
      </button>
      {fallo && <span role="status" className="text-sm text-muted">No se pudo reproducir. Vuelve a intentarlo.</span>}
    </span>
  );
}

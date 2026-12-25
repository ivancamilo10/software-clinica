"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Play, Square } from "@/components/iconos";

/** Lee el resumen con una voz en español instalada en el equipo. Las voces que mandan el texto a internet no se usan. */
const vozLocal = () => {
  const v = speechSynthesis.getVoices().filter((x) => x.localService && x.lang.toLowerCase().startsWith("es"));
  return v.find((x) => /es[-_](co|mx|us|419)/i.test(x.lang)) ?? v[0];
};
const suscribir = (f: () => void) => {
  if (!("speechSynthesis" in window)) return () => {};
  speechSynthesis.addEventListener("voiceschanged", f);
  return () => speechSynthesis.removeEventListener("voiceschanged", f);
};

export function Escuchar({ texto }: { texto: string }) {
  const hayVoz = useSyncExternalStore(suscribir, () => "speechSynthesis" in window && !!vozLocal(), () => false);
  const [hablando, setHablando] = useState(false);
  useEffect(() => () => void ("speechSynthesis" in window && speechSynthesis.cancel()), []);
  if (!hayVoz) return null;
  const alternar = () => {
    speechSynthesis.cancel();
    if (hablando) return setHablando(false);
    const m = new SpeechSynthesisUtterance(texto);
    m.voice = vozLocal();
    m.lang = m.voice.lang;
    m.onend = m.onerror = () => setHablando(false);
    setHablando(true);
    speechSynthesis.speak(m);
  };
  return (
    <button type="button" className="btn-ghost" onClick={alternar}>
      {hablando ? <Square size={16} /> : <Play size={16} />} {hablando ? "Parar" : "Escuchar"}
    </button>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "@/components/iconos";

type Reconocedor = {
  lang: string;
  interimResults: boolean;
  processLocally: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type Opciones = { langs: string[]; processLocally: true };
type Clase = { new (): Reconocedor; available?: (o: Opciones) => Promise<string>; install?: (o: Opciones) => Promise<boolean> };
const clase = () => (window as unknown as { SpeechRecognition?: Clase }).SpeechRecognition;
const IDIOMAS = ["es-CO", "es-MX", "es-US", "es-ES"];

/**
 * Hablarle al agente. Sólo aparece si el equipo entiende la voz por sí mismo: lo dicho nombra pacientes
 * y no se manda a ningún servicio de reconocimiento. En el celular está el micrófono del teclado.
 */
export function Dictar({ alHablar, alTerminar, ocupado }: { alHablar: (t: string) => void; alTerminar: (t: string) => void; ocupado: boolean }) {
  const [voz, setVoz] = useState<{ idioma: string; instalar: boolean } | null>(null);
  const [estado, setEstado] = useState<"quieto" | "preparando" | "oyendo">("quieto");
  const rec = useRef<Reconocedor | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const C = clase();
      if (!C?.available) return;
      for (const idioma of IDIOMAS) {
        const r = await C.available({ langs: [idioma], processLocally: true }).catch(() => "unavailable");
        if (!vivo) return;
        if (r !== "unavailable") return setVoz({ idioma, instalar: r !== "available" });
      }
    })();
    return () => {
      vivo = false;
      if (rec.current) {
        rec.current.onend = null;
        rec.current.abort();
      }
    };
  }, []);

  if (!voz) return null;
  const empezar = async () => {
    if (estado === "oyendo") return rec.current?.stop();
    const C = clase()!;
    setEstado("preparando");
    if (voz.instalar && !(await C.install?.({ langs: [voz.idioma], processLocally: true }).catch(() => false))) return setEstado("quieto");
    const r = new C();
    let dicho = "";
    r.lang = voz.idioma;
    r.interimResults = true;
    r.processLocally = true;
    r.onresult = (e) => {
      dicho = Array.from(e.results, (x) => x[0].transcript).join(" ").slice(0, 500);
      alHablar(dicho);
    };
    r.onerror = () => setEstado("quieto");
    r.onend = () => {
      rec.current = null;
      setEstado("quieto");
      if (dicho.trim()) alTerminar(dicho);
    };
    rec.current = r;
    r.start();
    setVoz({ ...voz, instalar: false });
    setEstado("oyendo");
  };
  return (
    <button type="button" onClick={empezar} disabled={ocupado || estado === "preparando"} aria-pressed={estado === "oyendo"} aria-label={estado === "oyendo" ? "Terminar de hablar" : "Hablarle al agente"} className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-full transition-colors disabled:cursor-default disabled:text-faint ${estado === "oyendo" ? "bg-danger text-white" : "text-brand hover:bg-well"}`}>
      {estado === "oyendo" ? <Square size={16} /> : <Mic size={18} />}
    </button>
  );
}

"use client";

import { useRef, useState, useTransition } from "react";
import { LoaderCircle, Send } from "@/components/iconos";
import { simularMensaje } from "@/lib/chat-actions";

const EJEMPLOS = ["Hola", "Quiero agendar una cita", "¿Dónde están ubicados?", "¿Qué crema me aplico para esta mancha?", "Llevo horas esperando, pésima atención", "Se me hinchó la cara y no puedo respirar", "Quiero hablar con una asesora"];

export function SimuladorChat({ telefono }: { telefono: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);
  const enviar = (texto: string) => {
    if (!texto.trim() || pendiente) return;
    const fd = new FormData();
    fd.set("telefono", telefono);
    fd.set("nombre", "Paciente de prueba");
    fd.set("texto", texto);
    empezar(async () => {
      const r = await simularMensaje({ error: null }, fd);
      setError(r.error);
      if (!r.error && campo.current) campo.current.value = "";
      campo.current?.focus();
    });
  };
  return (
    <div className="border-t border-line p-3">
      {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
      <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
        {EJEMPLOS.map((e) => (
          <button key={e} type="button" onClick={() => enviar(e)} disabled={pendiente} className="shrink-0 cursor-pointer rounded-full bg-well px-3 py-1.5 text-[13px] transition-colors hover:text-brand">
            {e}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          enviar(campo.current?.value ?? "");
        }}
      >
        <input ref={campo} className="input" placeholder="Escribe un mensaje" aria-label="Mensaje del paciente" maxLength={2000} autoComplete="off" />
        <button className="btn-primary !px-4" disabled={pendiente} aria-label="Enviar mensaje">
          {pendiente ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={18} />}
        </button>
      </form>
    </div>
  );
}

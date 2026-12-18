"use client";

import { useRef, useState, useTransition } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { responderChat } from "@/lib/chat-actions";

/** Caja de respuesta del chat: se vacía al enviar bien y conserva el texto si falla. Ctrl+Enter envía. */
export function ChatResponder({ conversacionId }: { conversacionId: number }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const enviar = () => {
    const f = form.current;
    if (!f || !f.reportValidity()) return;
    const fd = new FormData(f);
    empezar(async () => {
      const r = await responderChat({ error: null }, fd);
      setError(r.error);
      if (!r.error) f.reset();
    });
  };

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        enviar();
      }}
      className="space-y-2"
    >
      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <input type="hidden" name="id" value={conversacionId} />
      <div className="flex items-end gap-2">
        <textarea
          name="texto"
          required
          rows={2}
          maxLength={4000}
          placeholder="Escribe la respuesta…"
          className="input min-h-[44px] flex-1 resize-y"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              enviar();
            }
          }}
        />
        <button type="submit" className="btn-primary h-11" disabled={pendiente}>
          {pendiente ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />} Enviar
        </button>
      </div>
      <p className="text-[11px] text-faint">Ctrl + Enter para enviar. Tu nombre queda registrado en cada mensaje.</p>
    </form>
  );
}

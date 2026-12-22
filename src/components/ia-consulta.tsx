"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Sparkles, Square } from "lucide-react";

export type EstadoIA = "lista" | "sin_clave" | "sin_autorizacion";

const MAX_SEGUNDOS = 15 * 60;

/** Dictado y resumen. Entrega borradores: el médico los revisa antes de firmar. */
export function IaConsulta({ pacienteId, estado, alDictar }: { pacienteId: number; estado: EstadoIA; alDictar: (campos: Record<string, string>) => void }) {
  const [fase, setFase] = useState<"libre" | "grabando" | "procesando" | "resumiendo">("libre");
  const [segundos, setSegundos] = useState(0);
  const [aviso, setAviso] = useState<{ error?: boolean; texto: string }>();
  const [puntos, setPuntos] = useState<string[]>();
  const grabadora = useRef<MediaRecorder | null>(null);
  const reloj = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(
    () => () => {
      clearInterval(reloj.current);
      const g = grabadora.current;
      if (g && g.state !== "inactive") {
        g.onstop = null; // al salir de la pantalla no se envía nada
        g.stop();
        g.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  const pedir = async (url: string, init: RequestInit) => {
    const r = await fetch(url, init);
    const json = await r.json().catch(() => ({ error: "No se pudo completar." }));
    if (!r.ok) throw new Error(json.error);
    return json;
  };
  const fallo = (e: unknown) => setAviso({ error: true, texto: e instanceof Error ? e.message : "No se pudo completar." });

  const grabar = async () => {
    setAviso(undefined);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setAviso({ error: true, texto: "No hay acceso al micrófono. Permítelo en el navegador." });
    }
    const g = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 });
    const trozos: Blob[] = [];
    const inicio = Date.now();
    g.ondataavailable = (e) => trozos.push(e.data);
    g.onstop = async () => {
      clearInterval(reloj.current);
      stream.getTracks().forEach((t) => t.stop());
      setFase("procesando");
      const tipo = g.mimeType.split(";")[0] || "audio/webm";
      const fd = new FormData();
      fd.append("pacienteId", String(pacienteId));
      fd.append("segundos", String(Math.round((Date.now() - inicio) / 1000)));
      fd.append("audio", new File(trozos, `dictado.${tipo.includes("mp4") ? "mp4" : "webm"}`, { type: tipo }));
      try {
        const { campos } = await pedir("/api/ia/dictado", { method: "POST", body: fd });
        alDictar(campos);
        setAviso({ texto: "Borrador puesto en el formulario. Revísalo todo antes de guardar." });
      } catch (e) {
        fallo(e);
      }
      setFase("libre");
    };
    grabadora.current = g;
    g.start();
    setSegundos(0);
    setFase("grabando");
    reloj.current = setInterval(() => {
      const s = Math.round((Date.now() - inicio) / 1000);
      setSegundos(s);
      if (s >= MAX_SEGUNDOS && g.state === "recording") g.stop();
    }, 500);
  };

  const resumir = async () => {
    setAviso(undefined);
    setFase("resumiendo");
    try {
      const r = await pedir("/api/ia/resumen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pacienteId }) });
      setPuntos(r.puntos);
    } catch (e) {
      fallo(e);
    }
    setFase("libre");
  };

  if (estado !== "lista")
    return (
      <p className="mb-4 rounded-xl bg-well px-4 py-3 text-sm text-muted">
        {estado === "sin_clave" ? "Dictado y resumen con IA: pendientes de activar (falta la clave del proveedor)." : "Para usar dictado y resumen con IA, el paciente debe firmar la autorización de tratamiento de datos."}
      </p>
    );

  return (
    <section className="card mb-4 space-y-3 p-4 sm:px-6" aria-label="Asistente de la consulta">
      <div className="flex flex-wrap items-center gap-2">
        {fase === "grabando" ? (
          <button type="button" className="btn-primary" onClick={() => grabadora.current?.stop()}>
            <Square size={14} /> Terminar dictado · {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={grabar} disabled={fase !== "libre"}>
            <Mic size={15} /> {fase === "procesando" ? "Transcribiendo…" : "Dictar consulta"}
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={resumir} disabled={fase !== "libre"}>
          <Sparkles size={15} /> {fase === "resumiendo" ? "Resumiendo…" : "Resumir historial"}
        </button>
        <p className="text-xs text-muted">La IA sólo redacta borradores: no diagnostica y nada se guarda sin tu firma.</p>
      </div>
      {aviso && (
        <p role="status" className={`rounded-lg px-3 py-2 text-sm font-medium ${aviso.error ? "bg-rose-50 text-danger" : "bg-emerald-50 text-emerald-700"}`}>
          {aviso.texto}
        </p>
      )}
      {puntos && (
        <div className="rounded-lg bg-well px-4 py-3 text-sm">
          <p className="mb-1 font-semibold">Resumen generado por IA. Verifícalo contra la historia.</p>
          <ul className="list-disc space-y-1 pl-5">
            {puntos.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
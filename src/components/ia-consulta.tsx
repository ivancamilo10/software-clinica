"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardList, Mic, Square, Trash2, Upload } from "@/components/iconos";

export type EstadoIA = "sin_plan" | "lista" | "sin_clave" | "sin_autorizacion";

const MAX_SEGUNDOS = 15 * 60;

/** Dictado, audio subido y cuestionario previo. Entrega borradores: el médico los revisa antes de firmar. */
export function IaConsulta({
  pacienteId,
  turnoId,
  estado,
  alDictar,
  hayCuestionario,
  conBorrador,
  alDescartar,
}: {
  pacienteId: number;
  turnoId?: number;
  estado: EstadoIA;
  alDictar: (campos: Record<string, string>) => void;
  hayCuestionario: boolean;
  conBorrador: boolean;
  alDescartar: () => void;
}) {
  const [fase, setFase] = useState<"libre" | "grabando" | "procesando">("libre");
  const [segundos, setSegundos] = useState(0);
  const [aviso, setAviso] = useState<{ error?: boolean; texto: string }>();
  const [transcripcion, setTranscripcion] = useState<string>();
  const grabadora = useRef<MediaRecorder | null>(null);
  const [pausado, setPausado] = useState(false);
  const nivel = useRef<HTMLSpanElement>(null);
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

  const enviarAudio = async (archivo: File, segundos: number) => {
    setFase("procesando");
    setAviso(undefined);
    const fd = new FormData();
    fd.append("pacienteId", String(pacienteId));
    if (turnoId) fd.append("turnoId", String(turnoId));
    fd.append("segundos", String(segundos));
    fd.append("audio", archivo);
    try {
      const r = (await pedir("/api/ia/dictado", { method: "POST", body: fd })) as { campos: Record<string, string>; transcripcion: string; descartado: string[] };
      alDictar(r.campos);
      setTranscripcion(r.transcripcion);
      setAviso({ texto: `Borrador puesto en el formulario. Revísalo todo antes de guardar.${r.descartado.length ? ` Se descartó texto de ${r.descartado.join(", ")} que no dictaste.` : ""}` });
    } catch (e) {
      fallo(e);
    }
    setFase("libre");
  };

  const borrador = async (accion: "cuestionario" | "descartar") => {
    setAviso(undefined);
    try {
      const r = (await pedir("/api/ia/borrador", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pacienteId, accion }) })) as { campos?: Record<string, string> };
      if (r.campos) {
        alDictar(r.campos);
        setAviso({ texto: "Las respuestas del paciente quedaron en el formulario como borrador. Confírmalas con él." });
      } else {
        alDescartar();
        setAviso({ texto: "Borrador descartado. Borra del formulario lo que no quieras conservar." });
      }
    } catch (e) {
      fallo(e);
    }
  };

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
    let grabados = 0;
    // Medidor del micrófono: se ve de una vez si está oyendo.
    const sonido = new AudioContext();
    const medidor = sonido.createAnalyser();
    medidor.fftSize = 256;
    sonido.createMediaStreamSource(stream).connect(medidor);
    const onda = new Uint8Array(medidor.fftSize);
    g.ondataavailable = (e) => trozos.push(e.data);
    g.onstop = async () => {
      clearInterval(reloj.current);
      stream.getTracks().forEach((t) => t.stop());
      void sonido.close();
      setFase("procesando");
      const tipo = g.mimeType.split(";")[0] || "audio/webm";
      await enviarAudio(new File(trozos, `dictado.${tipo.includes("mp4") ? "mp4" : "webm"}`, { type: tipo }), Math.round(grabados / 1000));
      setFase("libre");
    };
    grabadora.current = g;
    g.start();
    setSegundos(0);
    setPausado(false);
    setFase("grabando");
    let antes = Date.now();
    reloj.current = setInterval(() => {
      const ahora = Date.now();
      if (g.state === "recording") grabados += ahora - antes;
      antes = ahora;
      medidor.getByteTimeDomainData(onda);
      const fuerza = g.state === "recording" ? Math.min(1, onda.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 70) : 0;
      if (nivel.current) nivel.current.style.transform = `scaleX(${fuerza})`;
      const s = Math.round(grabados / 1000);
      setSegundos(s);
      if (s >= MAX_SEGUNDOS && g.state === "recording") g.stop();
    }, 100);
  };

  if (estado !== "lista")
    return (
      <p className="mb-4 rounded-xl bg-well px-4 py-3 text-sm text-muted">
        {estado === "sin_plan" ? "El dictado y el resumen con IA hacen parte del plan Avanzado." : estado === "sin_clave" ? "El dictado con IA está sin activar: falta la clave del proveedor (OPENAI_API_KEY)." : "Para usar el dictado con IA, el paciente debe firmar la autorización de tratamiento de datos."}
      </p>
    );

  return (
    <section className="card mb-4 space-y-3 p-4 sm:px-6" aria-label="Asistente de la consulta">
      <div className="flex flex-wrap items-center gap-2">
        {fase === "grabando" ? (
          <>
            <button type="button" className="btn-primary" onClick={() => grabadora.current?.stop()}>
              <Square size={14} /> Terminar dictado
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                const g = grabadora.current;
                if (pausado) g?.resume();
                else g?.pause();
                setPausado(!pausado);
              }}
            >
              {pausado ? "Seguir dictando" : "Pausar"}
            </button>
            <span className="flex items-center gap-3 px-2">
              <span aria-hidden className="h-2 w-28 overflow-hidden rounded-full bg-well">
                <span ref={nivel} className="block h-full origin-left scale-x-0 rounded-full bg-acento transition-transform" />
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {pausado ? "En pausa, " : ""}
                {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}
              </span>
            </span>
          </>
        ) : (
          <button type="button" className="btn-primary" onClick={grabar} disabled={fase !== "libre"}>
            <Mic size={15} /> {fase === "procesando" ? "Transcribiendo…" : "Dictar consulta"}
          </button>
        )}
        <label className={`btn-ghost cursor-pointer ${fase !== "libre" ? "pointer-events-none opacity-55" : ""}`}>
          <Upload size={15} /> Subir audio
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void enviarAudio(f, 0);
            }}
          />
        </label>
        {hayCuestionario && (
          <button type="button" className="btn-ghost" onClick={() => void borrador("cuestionario")} disabled={fase !== "libre"}>
            <ClipboardList size={15} /> Traer respuestas del paciente
          </button>
        )}
        {conBorrador && (
          <button type="button" className="btn-ghost" onClick={() => void borrador("descartar")}>
            <Trash2 size={15} /> Descartar borrador
          </button>
        )}
        <p className="text-xs text-muted">La IA sólo redacta borradores: no diagnostica y nada se guarda sin tu firma.</p>
      </div>
      {aviso && (
        <p role="status" className={`rounded-lg px-3 py-2 text-sm font-medium ${aviso.error ? "bg-rose-50 text-danger" : "bg-emerald-50 text-emerald-700"}`}>
          {aviso.texto}
        </p>
      )}
      {transcripcion && (
        <details className="rounded-lg bg-well px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">Lo que se transcribió</summary>
          <p className="mt-2 whitespace-pre-line">{transcripcion}</p>
        </details>
      )}
    </section>
  );
}
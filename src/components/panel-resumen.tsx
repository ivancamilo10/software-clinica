"use client";

import { sinAlergias } from "@/lib/hc-legal";
import { useState } from "react";
import { AlertTriangle, Sparkles } from "@/components/iconos";
import type { ResumenHistorial } from "@/lib/resumen";
import { fmtFecha } from "@/lib/fechas";
import { Fototipo } from "@/components/fototipo";

/** Al abrir la consulta: lo que hay que recordar de este paciente, sin salir del formulario. */
export function PanelResumen({ pacienteId, r, iaLista }: { pacienteId: number; r: ResumenHistorial; iaLista: boolean }) {
  const [puntos, setPuntos] = useState<string[]>();
  const [error, setError] = useState<string>();
  const [cargando, setCargando] = useState(false);
  const sintetizar = async () => {
    setCargando(true);
    setError(undefined);
    const res = await fetch("/api/ia/resumen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pacienteId }) }).catch(() => null);
    const j = (await res?.json().catch(() => null)) as { puntos?: string[]; error?: string } | null;
    if (res?.ok && j?.puntos) setPuntos(j.puntos);
    else setError(j?.error ?? "No se pudo completar. Intenta de nuevo.");
    setCargando(false);
  };

  return (
    <aside aria-label="Resumen del historial" className="card space-y-5 p-5 text-sm xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
      <div>
        <h2 className="section-title">Antes de empezar</h2>
        <p className="text-muted">{r.total ? `${r.total} consulta${r.total === 1 ? "" : "s"} en la historia` : "Primera consulta con nosotros"}</p>
      </div>
      {r.alergias && sinAlergias(r.alergias) ? (
        <p className="text-muted">Alergias: {r.alergias}. Confírmalo con el paciente.</p>
      ) : r.alergias ? (
        <p className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 font-semibold text-danger">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> Alergias: {r.alergias}
        </p>
      ) : (
        <p className="text-muted">Sin alergias registradas. Confírmalo con el paciente.</p>
      )}
      {r.fototipo && <Fototipo valor={r.fototipo} />}

      {r.cuestionario && (
        <details open className="rounded-lg bg-oro-50 px-3 py-2.5">
          <summary className="cursor-pointer font-semibold">Lo que respondió por WhatsApp</summary>
          <dl className="mt-2 space-y-2">
            {r.cuestionario.respuestas.map((x) => (
              <div key={x.p}>
                <dt className="text-[13px] text-muted">{x.p}</dt>
                <dd>{x.r}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      {iaLista && r.total > 0 && (
        <div>
          <button type="button" onClick={() => void sintetizar()} disabled={cargando} className="btn-accion">
            <Sparkles size={15} /> {cargando ? "Resumiendo…" : "Resumir historial"}
          </button>
          {error && <p className="mt-2 text-danger">{error}</p>}
          {puntos && (
            <div className="mt-3 rounded-lg bg-well px-3 py-2.5">
              <p className="mb-1 font-semibold">Resumen sugerido por la IA. Verifícalo con la historia.</p>
              <ul className="list-disc space-y-1 pl-4">
                {puntos.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {r.diagnosticos.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-semibold">Diagnósticos previos</h3>
          <ul className="space-y-1.5">
            {r.diagnosticos.map((d) => (
              <li key={d.codigo ?? d.nombre} className="flex gap-2">
                <b className="w-12 shrink-0 font-semibold tabular-nums text-brand">{d.codigo ?? ""}</b>
                <span>
                  {d.nombre} <span className="text-muted">({d.veces > 1 ? `${d.veces} veces, ` : ""}{fmtFecha(d.ultima)})</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.atenciones.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-semibold">Últimas atenciones</h3>
          <ul className="space-y-2.5">
            {r.atenciones.map((a) => (
              <li key={a.id}>
                <p>
                  <span className="text-muted">{fmtFecha(a.fecha)}:</span> {a.motivo}
                </p>
                {a.plan && <p className="line-clamp-3 text-muted">{a.plan}</p>}
                {a.control && <p className="font-medium">{a.control}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.notas.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-semibold">Notas aclaratorias</h3>
          {r.notas.map((n) => (
            <p key={n.id} className="mb-1.5">
              <span className="text-muted">{fmtFecha(n.fecha)}, {n.motivo}:</span> {n.texto}
            </p>
          ))}
        </section>
      )}
      {r.consentimientos.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-semibold">Consentimientos</h3>
          <ul className="space-y-1">
            {r.consentimientos.map((c) => (
              <li key={c.id}>
                {c.titulo}, <span className={c.estado === "aceptado" ? "text-success" : "font-semibold text-danger"}>{c.estado}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

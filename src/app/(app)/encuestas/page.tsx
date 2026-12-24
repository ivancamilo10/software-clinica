import { normalizarCelular } from "@/lib/telefono";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { getEncuestas } from "@/lib/encuestas";
import { generarEncuestas } from "@/lib/encuestas-actions";
import { urlBase } from "@/lib/recordatorios";
import { Empty, PageHeader } from "@/components/ui";
import { fmtFechaHora, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Satisfacción" };

export default async function EncuestasPage() {
  await requerir("encuestas");
  const [r, base] = await Promise.all([getEncuestas(), urlBase().catch(() => "")]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Satisfacción de pacientes"
        subtitle="Genera el enlace de encuesta de cada paciente atendido y envíalo por WhatsApp. Las respuestas llegan aquí."
        action={
          <form action={generarEncuestas}>
            <button className="btn-primary">Generar enlaces pendientes</button>
          </form>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="card p-4"><p className="text-xs text-muted">Enviadas</p><p className="text-2xl font-bold tabular-nums">{String(r.enviadas)}</p></div>
        <div className="card p-4"><p className="text-xs text-muted">Respondidas</p><p className="text-2xl font-bold tabular-nums">{String(r.respondidas)}</p></div>
        <div className="card p-4"><p className="text-xs text-muted">Puntaje promedio</p><p className="text-2xl font-bold tabular-nums">{r.promedio == null ? "—" : r.promedio.toFixed(1)}</p></div>
        <div className="card p-4"><p className="text-xs text-muted">NPS</p><p className="text-2xl font-bold tabular-nums">{r.nps == null ? "—" : String(r.nps)}</p></div>
      </div>

      <p className="text-xs text-muted">
        <a href={`/exportar/encuestas?mes=${hoyISO().slice(0, 7)}`} className="font-semibold text-brand hover:underline">Descargar respuestas del mes (Excel)</a>
      </p>

      <div className="card p-2">
        {r.filas.length === 0 && <Empty>Aún no hay encuestas. Genera los enlaces de los pacientes atendidos.</Empty>}
        {r.filas.map(({ e, paciente, telefono, profesional }) => {
          const enlace = `${base}/encuesta/${e.token}`;
          const tel = normalizarCelular(telefono);
          const wa = tel ? `https://wa.me/${tel}?text=${encodeURIComponent(`Hola ${paciente.split(" ")[0]}, gracias por visitarnos. ¿Nos cuentas cómo fue tu atención? ${enlace}`)}` : null;
          return (
            <div key={e.id} className="fila md:grid-cols-[1.3fr_1fr_80px_80px_1.6fr]">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{paciente}</span>
                <span className="block text-xs text-muted">{profesional ?? "—"}</span>
              </span>
              <span className="text-xs text-muted">{fmtFechaHora(e.creadaEn)}</span>
              <span className="text-sm font-bold tabular-nums">{e.puntaje ? `${e.puntaje}/5` : "—"}</span>
              <span className="text-xs text-muted">{e.recomendaria != null ? `NPS ${e.recomendaria}` : ""}</span>
              <span className="min-w-0 text-xs">
                {e.respondidaEn ? (
                  <span className="text-muted">{e.comentario ?? "Sin comentario"}</span>
                ) : wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-accion">
                    Enviar por WhatsApp
                  </a>
                ) : (
                  <span className="text-muted">Sin celular registrado</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

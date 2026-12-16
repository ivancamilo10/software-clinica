import Link from "next/link";
import type { Metadata } from "next";
import { ExternalLink, Mail, MessageCircle, Send } from "lucide-react";
import { requerir } from "@/lib/auth";
import { getPanelRecordatorios, modoSimulacion } from "@/lib/recordatorios";
import { enviarPendientesAhora } from "@/lib/recordatorios-actions";
import { Empty, PageHeader } from "@/components/ui";
import { fmtFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Recordatorios" };

const ESTADO: Record<string, string> = {
  pendiente: "bg-well text-ink",
  enviado: "bg-emerald-50 text-emerald-700",
  fallido: "bg-rose-50 text-danger",
  cancelado: "bg-well text-muted line-through",
};

export default async function RecordatoriosPage() {
  await requerir("recordatorios");
  const { lista, resumen } = await getPanelRecordatorios();
  const simulacion = modoSimulacion();

  return (
    <div>
      <PageHeader
        title="Recordatorios y portal"
        subtitle="Confirmaciones y recordatorios de citas por WhatsApp o correo, sólo a pacientes que lo autorizaron. Bajan el ausentismo."
        action={
          <form action={enviarPendientesAhora}>
            <button className="btn-primary">
              Enviar pendientes ahora <Send size={16} strokeWidth={1.8} />
            </button>
          </form>
        }
      />

      {simulacion && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>Modo simulación:</b> los mensajes no salen; se guardan como enviados para que veas el texto exacto. Para enviarlos de verdad hay que conectar un proveedor de
          correo y de WhatsApp (ver capacitación, Paso 9).
        </p>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-4">
        <Cifra label="Programados" valor={resumen.pendientes} />
        <Cifra label="Listos para enviar" valor={resumen.vencidos} />
        <Cifra label="Enviados" valor={resumen.enviados} />
        <Cifra label="Fallidos" valor={resumen.fallidos} tono={resumen.fallidos ? "text-danger" : undefined} />
      </div>

      <div className="mb-8 card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="font-semibold">Portal de reservas para pacientes</p>
          <p className="text-sm text-muted">Compártelo en tu web, redes y WhatsApp Business. Las reservas llegan a la agenda marcadas como «Web».</p>
        </div>
        <Link href="/reservar" target="_blank" className="btn-primary">
          Abrir portal <ExternalLink size={16} strokeWidth={1.8} />
        </Link>
      </div>

      <section className="space-y-4">
        <h2 className="section-title">Mensajes</h2>
        <div className="card p-2">
          {lista.length === 0 && <Empty>Aún no hay recordatorios. Se programan al dar un turno a un paciente que aceptó recibirlos.</Empty>}
          {lista.map(({ r, paciente, pacienteId, inicio, origen }) => {
            const Icon = r.canal === "email" ? Mail : MessageCircle;
            return (
              <details key={r.id} className="fila block">
                <summary className="grid cursor-pointer list-none items-center gap-3 md:grid-cols-[auto_1.3fr_1fr_1fr_auto]">
                  <span className="icon-tile size-9">
                    <Icon size={16} strokeWidth={1.6} />
                  </span>
                  <span className="min-w-0">
                    <Link href={`/pacientes/${pacienteId}`} className="block truncate text-sm font-semibold hover:text-brand">
                      {paciente}
                    </Link>
                    <span className="block text-xs text-muted">
                      {r.tipo === "confirmacion" ? "Confirmación" : "Recordatorio 24 h"} · cita {fmtFechaHora(inicio)}
                      {origen === "portal" && " · Web"}
                    </span>
                  </span>
                  <span className="text-xs text-muted">Programado {fmtFechaHora(r.programadoPara)}</span>
                  <span className="text-xs text-muted">{r.enviadoEn ? `Enviado ${fmtFechaHora(r.enviadoEn)}` : r.error ? r.error : ""}</span>
                  <span className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${ESTADO[r.estado]}`}>{r.estado}</span>
                </summary>
                {r.mensaje && <p className="mt-3 whitespace-pre-line rounded-xl bg-well p-3 text-[13px]">{r.mensaje}</p>}
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Cifra({ label, valor, tono }: { label: string; valor: number; tono?: string }) {
  return (
    <div className="card p-5">
      <p className="label">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tono ?? ""}`}>{valor}</p>
    </div>
  );
}

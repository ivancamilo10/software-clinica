import Link from "next/link";
import { portalAbierto } from "@/lib/portal";
import type { Metadata } from "next";
import { ExternalLink, Mail, MessageCircle, Send } from "lucide-react";
import { requerir } from "@/lib/auth";
import { getPanelRecordatorios } from "@/lib/recordatorios";
import { enviarPendientesAhora } from "@/lib/recordatorios-actions";
import { Aviso, Empty, Field, PageHeader } from "@/components/ui";
import { BotonEnviando } from "@/components/ui/boton-enviando";
import { Casilla, ConfigForm } from "@/components/config-form";
import { getCola } from "@/lib/cola";
import { reintentarCola } from "@/lib/config-actions";
import { getConfig } from "@/lib/configuracion";
import { mensajeSinConfigurar, modo } from "@/lib/modos";
import { puede } from "@/lib/permisos";
import { fmtFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Recordatorios" };

const ESTADO: Record<string, string> = {
  pendiente: "bg-well text-ink",
  enviado: "bg-emerald-50 text-emerald-700",
  fallido: "bg-rose-50 text-danger",
  cancelado: "bg-well text-muted line-through",
};

export default async function RecordatoriosPage() {
  const u = await requerir("recordatorios");
  const [{ lista, resumen }, cola, c] = await Promise.all([getPanelRecordatorios(), getCola(), getConfig("recordatorios")]);
  const m = modo("whatsapp");

  return (
    <div>
      <PageHeader
        title="Recordatorios"
        subtitle="Confirmaciones y recordatorios de citas por WhatsApp o correo, sólo a pacientes que lo autorizaron. Bajan el ausentismo."
        action={
          <form action={enviarPendientesAhora}>
            <button className="btn-primary">
              Enviar pendientes ahora <Send size={16} strokeWidth={1.8} />
            </button>
          </form>
        }
      />

      {m === "sin_configurar" && <Aviso tono="aviso" className="mb-6">{mensajeSinConfigurar("whatsapp")} Los mensajes quedarán como fallidos, con ese motivo.</Aviso>}

      <div className="mb-8 grid gap-4 sm:grid-cols-4">
        <Cifra label="Programados" valor={resumen.pendientes} />
        <Cifra label="Listos para enviar" valor={resumen.vencidos} />
        <Cifra label="Enviados" valor={resumen.enviados} />
        <Cifra label="Fallidos" valor={resumen.fallidos} tono={resumen.fallidos ? "text-danger" : undefined} />
      </div>

      {portalAbierto() && (
      <div className="mb-8 card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="font-semibold">Portal de reservas para pacientes</p>
          <p className="text-sm text-muted">Compártelo en tu web, redes y WhatsApp Business. Las reservas llegan a la agenda marcadas como «Web».</p>
        </div>
        <Link href="/reservar" target="_blank" className="btn-primary">
          Abrir portal <ExternalLink size={16} strokeWidth={1.8} />
        </Link>
      </div>
      )}

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="section-title">Otros envíos con problemas ({cola.fallidos + cola.pendientes})</h2>
            {cola.fallidos > 0 && (
              <form action={reintentarCola}>
                <BotonEnviando className="btn-accion" enviando="Reintentando…">
                  Reintentar todo
                </BotonEnviando>
              </form>
            )}
          </div>
          <ul className="card divide-y divide-line px-4 text-sm">
            {cola.lista.length === 0 && <li className="py-4 text-muted">Consentimientos, facturas e indicaciones salieron sin problemas.</li>}
            {cola.lista.map((x) => (
              <li key={x.id} className="py-3">
                <p className="font-medium">
                  {x.tipo === "factus" ? "Factura electrónica" : x.tipo === "wa_documento" ? "Documento por WhatsApp" : "Mensaje de WhatsApp"}, {x.estado === "fallido" ? "no salió" : `se reintenta el ${fmtFechaHora(x.proximoIntento)}`}
                </p>
                {x.error && <p className="text-muted">{x.error}</p>}
              </li>
            ))}
          </ul>
        </section>
        {puede(u.rol, "configuracion") && (
          <section className="card p-5">
            <h2 className="section-title mb-3">Qué se envía solo</h2>
            <ConfigForm clave="recordatorios">
              <div className="grid grid-cols-3 gap-3">
                <Field label="Recordatorio (horas antes)">
                  <input name="horas1" type="number" min={1} max={168} className="input" defaultValue={c.horasAntes[0] ?? ""} />
                </Field>
                <Field label="Segundo recordatorio">
                  <input name="horas2" type="number" min={1} max={168} className="input" defaultValue={c.horasAntes[1] ?? ""} placeholder="Opcional" />
                </Field>
                <Field label="Cuestionario previo" hint="Horas antes; 0 lo apaga.">
                  <input name="anamnesisHoras" type="number" min={0} max={168} className="input" defaultValue={c.anamnesisHoras} />
                </Field>
              </div>
              <Casilla name="consentimientoAlAgendar" marcada={c.consentimientoAlAgendar}>
                Enlace para firmar el consentimiento, al agendar un procedimiento que lo exige
              </Casilla>
              <Casilla name="indicacionesAlAtender" marcada={c.indicacionesAlAtender}>
                Cuidados posteriores, al firmar la consulta
              </Casilla>
            </ConfigForm>
          </section>
        )}
      </div>

      <section className="space-y-4">
        <h2 className="section-title">Confirmaciones y recordatorios</h2>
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
                      {r.tipo === "confirmacion" ? "Confirmación" : `Recordatorio ${r.tipo.replace("recordatorio_", "").replace("h", " h")}`} · cita {fmtFechaHora(inicio)}
                      {origen === "portal" && " · Web"}
                    </span>
                  </span>
                  <span className="text-xs text-muted">Programado {fmtFechaHora(r.programadoPara)}</span>
                  <span className="text-xs text-muted">{r.enviadoEn ? `Enviado ${fmtFechaHora(r.enviadoEn)}` : r.error ? r.error : ""}</span>
                  <span className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${ESTADO[r.estado]}`}>{r.estado}{r.simulado && " (prueba)"}</span>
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

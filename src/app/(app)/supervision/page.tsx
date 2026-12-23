import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AlertTriangle } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { getSupervision } from "@/lib/calidad";
import { getConfig } from "@/lib/configuracion";
import { leerRango } from "@/lib/rango";
import { analizarAhora, atenderAlerta, crearResumen } from "@/lib/config-actions";
import { fmtFechaHora } from "@/lib/fechas";
import { Cifra, Empty, Field, PageHeader } from "@/components/ui";
import { FiltroRango } from "@/components/filtro-rango";
import { Casilla, ConfigForm } from "@/components/config-form";
import { Barras } from "@/components/ui/charts";
import { BotonEnviando } from "@/components/ui/boton-enviando";

export const metadata: Metadata = { title: "Calidad de atención" };

const ALERTAS = { molestia: "Paciente molesto", lenguaje: "Lenguaje inadecuado", urgencia: "Urgencia sin escalar", demora: "Respuesta tardía", desatencion: "Sin atender" } as const;
const min = (n: number | null) => (n == null ? "—" : n < 1 ? "menos de 1 min" : n < 90 ? `${Math.round(n)} min` : `${(n / 60).toFixed(1).replace(".", ",")} h`);
const nota = (n: number | null) => (n == null ? "—" : n.toFixed(1).replace(".", ","));

export default async function SupervisionPage({ searchParams }: PageProps<"/supervision">) {
  await connection();
  const u = await requerir("supervision");
  const sp = await searchParams;
  const rango = leerRango(sp);
  const asesora = typeof sp.asesora === "string" && sp.asesora !== "" ? Number(sp.asesora) : undefined;
  const [d, config] = await Promise.all([getSupervision(rango, asesora), getConfig("calidad")]);
  const gestiona = puede(u.rol, "gestionarSupervision");
  const abreChat = puede(u.rol, "chat");
  const { chats, intencion, agendadas, cumplidas, escaladas } = d.embudo;
  const de = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} % del paso anterior` : "");
  const qs = (a?: string) => `/supervision?${new URLSearchParams({ ...rango, ...(a !== undefined && { asesora: a }) })}`;

  return (
    <div>
      <PageHeader
        title="Calidad de atención"
        subtitle="Cómo se responde por WhatsApp, sin leer cada chat. Los puntajes son automáticos: úsalos como guía."
        action={
          <div className="flex gap-2">
            <a href={`/supervision/exportar?${new URLSearchParams(rango)}`} className="btn-ghost">
              Descargar Excel
            </a>
            {gestiona && (
              <form action={analizarAhora}>
                <BotonEnviando className="btn-primary" enviando="Analizando…">
                  Analizar ahora
                </BotonEnviando>
              </form>
            )}
          </div>
        }
      />
      <FiltroRango base="/supervision" {...rango} />

      {d.alertas.length > 0 && (
        <section className="mb-8">
          <h2 className="section-title mb-3">
            <AlertTriangle size={18} className="text-danger" /> Alertas por atender ({d.alertas.length})
          </h2>
          <ul className="card divide-y divide-line px-2">
            {d.alertas.map(({ a, conversacion, asesora: quien }) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3.5">
                <span className={`pill w-44 justify-center ${a.severidad === "alta" ? "bg-rose-50 text-danger" : "bg-amber-50 text-amber-900"}`}>{ALERTAS[a.tipo as keyof typeof ALERTAS]}</span>
                <span className="min-w-60 flex-1 text-sm">
                  <span className="block">{a.detalle}</span>
                  <span className="text-[13px] text-muted">
                    {conversacion}
                    {quien && `, ${quien}`}, {fmtFechaHora(a.creadaEn)}
                  </span>
                </span>
                {abreChat && (
                  <Link href={`/chat/${a.conversacionId}`} className="btn-accion">
                    Abrir chat
                  </Link>
                )}
                {gestiona && (
                  <form action={atenderAlerta}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="btn-accion">Marcar atendida</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-8">
        <h2 className="section-title mb-3">De la conversación a la cita</h2>
        <div className="card grid gap-8 p-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <Barras
            max={Math.max(chats, 1)}
            datos={[
              { nombre: "Chats iniciados", v: chats, texto: String(chats) },
              { nombre: "Querían una cita", v: intencion, texto: String(intencion), sub: de(intencion, chats) },
              { nombre: "Agendaron", v: agendadas, texto: String(agendadas), sub: de(agendadas, intencion) },
              { nombre: "Confirmaron o asistieron", v: cumplidas, texto: String(cumplidas), sub: de(cumplidas, agendadas) },
            ]}
          />
          <div className="grid gap-3">
            <Cifra k="Conversión a cita" v={intencion ? `${Math.round((agendadas / intencion) * 100)} %` : "—"} sub="de quienes la pidieron" />
            <Cifra k="Pasaron a una asesora" v={escaladas} sub={chats ? `${Math.round((escaladas / chats) * 100)} % de los chats` : undefined} />
          </div>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="section-title mb-3">Quién atiende y cómo</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                {["Quién", "Chats", "Mensajes", "Primera respuesta", "Promedio", "Cortesía", "Claridad", "Exactitud", "Puntaje"].map((h, i) => (
                  <th key={h} className={`px-4 py-3 font-medium ${i ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {d.porAsesora.map((a) => (
                <tr key={a.id ?? "bot"} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">
                    <Link href={qs(String(a.id ?? 0))} className="font-semibold hover:text-brand hover:underline">
                      {a.nombre}
                    </Link>
                    {a.molestias > 0 && <span className="block text-[13px] text-danger">{a.molestias} con paciente molesto</span>}
                  </td>
                  <td className="px-4 py-3 text-right">{a.conversaciones}</td>
                  <td className="px-4 py-3 text-right">{a.mensajes ?? "—"}</td>
                  <td className={`px-4 py-3 text-right ${a.primera != null && a.primera > config.primeraRespuestaMin ? "font-semibold text-danger" : ""}`}>{min(a.primera)}</td>
                  <td className="px-4 py-3 text-right">{min(a.promedio)}</td>
                  <td className="px-4 py-3 text-right">{nota(a.cortesia)}</td>
                  <td className="px-4 py-3 text-right">{nota(a.claridad)}</td>
                  <td className="px-4 py-3 text-right">{nota(a.exactitud)}</td>
                  <td className="px-4 py-3 text-right text-base font-semibold">{nota(a.puntaje)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.porAsesora.length === 0 && <Empty>Aún no hay conversaciones evaluadas en este período.{gestiona && " Pulsa «Analizar ahora»."}</Empty>}
        </div>
        <p className="mt-2 text-[13px] text-muted">Puntajes de 1 a 5. En rojo, lo que supera {config.primeraRespuestaMin} minutos de primera respuesta.</p>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="section-title">Conversaciones, de menor a mayor puntaje</h2>
            {asesora !== undefined && (
              <Link href={qs()} className="text-sm font-semibold text-brand hover:underline">
                Ver todas
              </Link>
            )}
          </div>
          <ul className="card divide-y divide-line px-2">
            {d.evaluaciones.length === 0 && (
              <li className="py-2">
                <Empty>Sin evaluaciones en este período.</Empty>
              </li>
            )}
            {d.evaluaciones.map(({ e, conversacion, asesora: quien }) => (
              <li key={e.id} className="px-3 py-3.5 text-sm">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  {abreChat ? (
                    <Link href={`/chat/${e.conversacionId}`} className="font-semibold hover:text-brand hover:underline">
                      {conversacion}
                    </Link>
                  ) : (
                    <b className="font-semibold">{conversacion}</b>
                  )}
                  <span className="tabular-nums text-muted">
                    Cortesía {e.cortesia}, claridad {e.claridad}, exactitud {e.exactitud}
                  </span>
                </p>
                <p className="mt-0.5">{e.justificacion}</p>
                <p className="text-[13px] text-muted">
                  {quien ?? "Asistente automático"}, {fmtFechaHora(e.fecha)}, evaluado por {e.modelo === "reglas" || e.modelo === "sandbox" ? "reglas" : "IA"}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="section-title mb-3">Resúmenes</h2>
            {gestiona && (
              <form action={crearResumen} className="mb-3 flex gap-2">
                <BotonEnviando className="btn-accion" name="periodo" value="diario" enviando="Generando…">
                  Resumir ayer
                </BotonEnviando>
                <BotonEnviando className="btn-accion" name="periodo" value="semanal" enviando="Generando…">
                  Resumir semana
                </BotonEnviando>
              </form>
            )}
            {d.resumenes.length === 0 && <Empty>Se genera uno cada mañana y otro cada lunes.</Empty>}
            <div className="space-y-2">
              {d.resumenes.map((r, i) => (
                <details key={r.id} open={i === 0} className="card">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">{r.periodo === "diario" ? `Día ${r.desde}` : `Semana del ${r.desde} al ${r.hasta}`}</summary>
                  <div className="space-y-3 border-t border-line px-4 py-3 text-sm">
                    {(
                      [
                        ["Hallazgos", r.contenido.hallazgos],
                        ["Cuellos de botella", r.contenido.cuellos],
                        ["Qué hacer", r.contenido.acciones],
                      ] as const
                    ).map(([t, xs]) => (
                      <div key={t}>
                        <h3 className="font-semibold">{t}</h3>
                        <ul className="mt-1 list-disc space-y-1 pl-4">
                          {xs.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    <a href={`/supervision/exportar?resumen=${r.id}`} className="inline-block font-semibold text-brand hover:underline">
                      Descargar PDF
                    </a>
                  </div>
                </details>
              ))}
            </div>
          </section>
          {puede(u.rol, "configuracion") && (
            <section className="card p-5">
              <h2 className="section-title mb-3">Cuándo avisar</h2>
              <ConfigForm clave="calidad">
                <Field label="Primera respuesta tardía (min)">
                  <input name="primeraRespuestaMin" type="number" min={1} className="input" defaultValue={config.primeraRespuestaMin} required />
                </Field>
                <Field label="Paciente desatendido (min)">
                  <input name="desatencionMin" type="number" min={5} className="input" defaultValue={config.desatencionMin} required />
                </Field>
                <Casilla name="resumenDiario" marcada={config.resumenDiario}>
                  Resumen cada mañana
                </Casilla>
                <Casilla name="resumenSemanal" marcada={config.resumenSemanal}>
                  Resumen cada lunes
                </Casilla>
              </ConfigForm>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

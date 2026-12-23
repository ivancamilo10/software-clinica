import type { Metadata } from "next";
import { connection } from "next/server";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { getConsumo } from "@/lib/uso";
import { fmtDiaISO, fmtFechaHora, fmtMoneda, hoyISO } from "@/lib/fechas";
import { Aviso, Empty, Field, PageHeader } from "@/components/ui";
import { Barras, Columnas } from "@/components/ui/charts";
import { ConfigForm } from "@/components/config-form";

export const metadata: Metadata = { title: "Consumo por uso" };

const SERVICIOS: Record<string, { l: string; que: string }> = {
  llm: { l: "Inteligencia artificial (texto)", que: "Resúmenes, borradores, clasificación de mensajes y evaluaciones" },
  stt: { l: "Transcripción de voz", que: "Dictados de la consulta" },
  whatsapp: { l: "Mensajes de WhatsApp", que: "Lo cobra Meta; las plantillas cuestan, responder dentro de 24 horas no" },
  factus: { l: "Facturas electrónicas", que: "Documentos emitidos según tu plan de Factus" },
};
const MODULOS: Record<string, string> = { historia: "Historia clínica", whatsapp: "Asistente de WhatsApp", supervision: "Calidad de atención", facturacion: "Facturación", consentimientos: "Consentimientos", recordatorios: "Recordatorios" };
const usd = (n: number) => `US$ ${n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 })}`;

export default async function ConsumoPage({ searchParams }: PageProps<"/consumo">) {
  await connection();
  const u = await requerir("consumo");
  const sp = await searchParams;
  const actual = hoyISO().slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : actual;
  const d = await getConsumo(mes);
  const p = d.presupuesto;
  const total = d.porServicio.reduce((a, x) => a + x.costo, 0);
  const cop = (n: number) => fmtMoneda(n * p.trm);
  const barras = [
    { k: "Todo", gasto: d.gastoMes, tope: p.topeTotalUsd },
    { k: "Inteligencia artificial", gasto: d.gastoIa, tope: p.topeIaUsd },
  ].map((x) => ({ ...x, pct: x.tope ? (x.gasto / x.tope) * 100 : 0 }));
  const alerta = barras.filter((x) => x.pct >= p.avisoPct);
  const cantidad = (x: (typeof d.porServicio)[number]) => (x.servicio === "stt" ? `${(x.segundos / 60).toFixed(1)} min de audio` : x.servicio === "llm" ? `${x.n} consultas, ${(x.entrada + x.salida).toLocaleString("es-CO")} tokens` : `${x.n} ${x.servicio === "whatsapp" ? "mensajes" : "documentos"}`);

  return (
    <div>
      <PageHeader
        title="Consumo por uso"
        subtitle="Lo que cobran aparte los servicios externos. Son costos estimados: la factura final la emite cada proveedor."
        action={
          <form className="flex items-end gap-2">
            <Field label="Mes">
              <input type="month" name="mes" defaultValue={mes} max={actual} className="input h-10" />
            </Field>
            <button className="btn-ghost">Ver</button>
          </form>
        }
      />
      {mes === actual && alerta.map((x) => (
        <Aviso key={x.k} tono={x.pct >= 100 ? "error" : "aviso"} className="mb-4">
          <b className="font-semibold">{x.k}:</b> llevas el {Math.round(x.pct)} % del presupuesto de este mes.
          {x.pct >= 100 && x.k !== "Todo" && " La IA está detenida hasta que subas el tope o empiece el próximo mes."}
        </Aviso>
      ))}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-6">
            <p className="label">Costo estimado del mes</p>
            <p className="text-[44px] font-semibold leading-tight tabular-nums">{cop(total)}</p>
            <p className="text-muted">
              {usd(total)} a {fmtMoneda(p.trm)} por dólar
            </p>
            <ul className="mt-5 divide-y divide-line">
              {Object.entries(SERVICIOS).map(([k, s]) => {
                const x = d.porServicio.find((y) => y.servicio === k);
                return (
                  <li key={k} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-3">
                    <span className="min-w-60 flex-1">
                      <span className="block font-semibold">{s.l}</span>
                      <span className="text-[13px] text-muted">{s.que}</span>
                    </span>
                    <span className="text-sm text-muted">
                      {x ? cantidad(x) : "sin uso"}
                      {x && x.simulados > 0 && " (de prueba)"}
                    </span>
                    <span className="w-28 text-right font-semibold tabular-nums">{cop(x?.costo ?? 0)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="section-title mb-3">Día a día</h2>
            {d.diario.length ? <Columnas etiqueta="Costo estimado por día en dólares" formato="usd" series={[{ k: "costo", nombre: "Costo", color: "#8a3a62" }]} datos={d.diario.map((x) => ({ x: x.dia.slice(8), titulo: fmtDiaISO(x.dia), v: { costo: x.costo } }))} /> : <Empty>Sin consumo este mes.</Empty>}
          </section>
          <section className="card overflow-x-auto p-5">
            <h2 className="section-title mb-3">Últimos consumos</h2>
            <table className="w-full min-w-[560px] text-sm">
              <tbody>
                {d.detalle.map((x) => (
                  <tr key={x.id} className="border-t border-line">
                    <td className="py-2 pr-4 text-muted">{fmtFechaHora(x.fecha)}</td>
                    <td className="py-2 pr-4">{MODULOS[x.modulo] ?? x.modulo}</td>
                    <td className="py-2 pr-4">{x.operacion}</td>
                    <td className="py-2 pr-4 text-muted">
                      {x.modelo}
                      {x.simulado && " (prueba)"}
                    </td>
                    <td className="py-2 text-right tabular-nums">{usd(x.costoUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card space-y-4 p-5">
            <h2 className="section-title">Presupuesto de este mes</h2>
            {barras.map((x) => (
              <div key={x.k}>
                <div className="flex justify-between text-sm">
                  <span>{x.k}</span>
                  <span className="tabular-nums text-muted">
                    {usd(x.gasto)} de {usd(x.tope)}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-well" role="meter" aria-label={`Presupuesto: ${x.k}`} aria-valuenow={Math.round(x.pct)} aria-valuemin={0} aria-valuemax={100}>
                  <div className={`h-full rounded-full ${x.pct >= p.avisoPct ? "bg-danger" : "bg-brand"}`} style={{ width: `${Math.min(100, Math.max(1, x.pct))}%` }} />
                </div>
              </div>
            ))}
          </section>
          {puede(u.rol, "configuracion") && (
            <section className="card p-5">
              <h2 className="section-title mb-3">Ajustar topes</h2>
              <ConfigForm clave="presupuesto">
                <Field label="Tope de IA (USD al mes)" hint="Al llegar, el dictado y los resúmenes se detienen solos.">
                  <input name="topeIaUsd" type="number" min={0} step="any" className="input" defaultValue={p.topeIaUsd} required />
                </Field>
                <Field label="Tope total (USD al mes)" hint="Sólo avisa: no detiene mensajes ni facturas.">
                  <input name="topeTotalUsd" type="number" min={0} step="any" className="input" defaultValue={p.topeTotalUsd} required />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Avisar al (%)">
                    <input name="avisoPct" type="number" min={10} max={100} className="input" defaultValue={p.avisoPct} required />
                  </Field>
                  <Field label="Pesos por dólar">
                    <input name="trm" type="number" min={500} step="any" className="input" defaultValue={p.trm} required />
                  </Field>
                </div>
              </ConfigForm>
            </section>
          )}
          <section className="card p-5">
            <h2 className="section-title mb-4">Qué lo consume</h2>
            {d.porModulo.length ? <Barras datos={d.porModulo.slice(0, 8).map((x) => ({ nombre: `${MODULOS[x.modulo] ?? x.modulo}: ${x.operacion}`, v: x.costo, texto: usd(x.costo), sub: `${x.n} veces` }))} /> : <Empty>Sin consumo.</Empty>}
          </section>
          <section className="card p-5 text-sm">
            <h2 className="section-title mb-2">Quién lo usa</h2>
            {d.porUsuario.map((x) => (
              <p key={x.nombre} className="flex justify-between border-t border-line py-2 first-of-type:border-0">
                <span>{x.nombre}</span>
                <span className="text-muted">{x.n} usos</span>
              </p>
            ))}
          </section>
          <p className="text-[13px] text-muted">El alojamiento en la nube y la base de datos también se pagan por aparte, según el plan que contrates.</p>
        </aside>
      </div>
    </div>
  );
}

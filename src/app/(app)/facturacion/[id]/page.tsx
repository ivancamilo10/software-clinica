import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, FileJson } from "lucide-react";
import { requerir } from "@/lib/auth";
import { edadCartera, getFactura, numeroFactura } from "@/lib/facturacion";
import { anularFactura, pagarFactura, radicarFactura } from "@/lib/facturacion-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { EstadoFactura } from "@/components/estado-factura";
import { fmtDiaISO, fmtFecha, fmtFechaHora, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Factura" };

export default async function FacturaPage({ params }: PageProps<"/facturacion/[id]">) {
  await requerir("facturacion");
  const { id } = await params;
  const fac = await getFactura(Number(id));
  if (!fac) notFound();
  const { f, aseguradora: a, lineas } = fac;
  const hoy = hoyISO();
  const dias = f.estado === "radicada" ? edadCartera(f.radicadaEn) : null;

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
        <Link href="/facturacion" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand">
          <ArrowLeft size={14} /> Facturación
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[28px] font-semibold tracking-tight">Factura {numeroFactura(f.consecutivo)}</h1>
          <EstadoFactura estado={f.estado} glosa={f.glosa} />
        </div>
        <p className="-mt-4 text-sm text-muted">
          {a.nombre}
          {a.nit && ` · NIT ${a.nit}`} · periodo {fmtDiaISO(f.periodoDesde)} – {fmtDiaISO(f.periodoHasta)} · emitida {fmtFecha(f.emitidaEn)}
        </p>

        <div className="grid gap-4 sm:grid-cols-3">
          <Dato label="Total facturado" valor={fmtMoneda(f.total)} />
          <Dato
            label={f.estado === "pagada" ? "Pagado por la EPS" : "Radicado"}
            valor={f.estado === "pagada" ? fmtMoneda(f.valorPagado ?? 0) : (f.numeroRadicado ?? "—")}
            nota={f.radicadaEn ? `Radicada el ${fmtDiaISO(f.radicadaEn)}${dias != null ? ` · hace ${dias} días` : ""}` : undefined}
          />
          <Dato
            label="Glosa"
            valor={f.glosa != null ? fmtMoneda(f.glosa) : "—"}
            nota={f.pagadaEn ? `Pagada el ${fmtDiaISO(f.pagadaEn)}` : undefined}
            tono={Number(f.glosa ?? 0) > 0 ? "text-danger" : undefined}
          />
        </div>
        {f.observaciones && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Observaciones: {f.observaciones}</p>}

        <section className="space-y-4">
          <h2 className="section-title">Detalle ({lineas.length} atenciones)</h2>
          <div className="card p-2">
            {lineas.map((l) => (
              <div key={l.p.id} className="fila md:grid-cols-[1.2fr_1.6fr_1fr_auto]">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{l.paciente}</span>
                  <span className="block text-xs text-muted">{l.documento}</span>
                </span>
                <span className="min-w-0 text-xs text-muted">
                  <span className="block truncate text-sm text-ink">
                    {l.servicio && <b>{l.servicio} </b>}
                    {l.servicioNombre ?? l.p.concepto}
                  </span>
                  {l.profesional} · {l.sede}
                </span>
                <span className="text-xs text-muted">{fmtFechaHora(l.atencion ?? l.p.fecha)}</span>
                <span className="text-sm font-bold tabular-nums">{fmtMoneda(l.p.monto)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="space-y-6 xl:pt-10">
        <section className="space-y-4">
          <h2 className="section-title">RIPS</h2>
          <div className="card space-y-3 p-4 text-sm">
            <p className="text-muted">
              Registro Individual de Prestación de Servicios: el detalle que exige el Ministerio junto con la factura electrónica. Revísalo con el validador oficial antes de
              enviarlo.
            </p>
            <a href={`/facturacion/${f.id}/rips`} className="btn-primary w-full">
              Descargar RIPS (JSON) <FileJson size={16} strokeWidth={1.8} />
            </a>
          </div>
        </section>

        {f.estado === "emitida" && (
          <section className="space-y-4">
            <h2 className="section-title">Radicar</h2>
            <ActionForm action={radicarFactura} className="card space-y-3 p-4">
              <input type="hidden" name="id" value={f.id} />
              <Field label="Fecha de radicación">
                <input type="date" name="radicadaEn" defaultValue={hoy} max={hoy} className="input" required />
              </Field>
              <Field label="Número de radicado" hint="El que te entrega la EPS al recibirla.">
                <input name="numeroRadicado" className="input" required minLength={3} maxLength={40} />
              </Field>
              <SubmitButton>Marcar como radicada</SubmitButton>
            </ActionForm>
          </section>
        )}

        {f.estado === "radicada" && (
          <section className="space-y-4">
            <h2 className="section-title">Registrar pago</h2>
            <ActionForm action={pagarFactura} className="card space-y-3 p-4">
              <input type="hidden" name="id" value={f.id} />
              <Field label="Fecha del pago">
                <input type="date" name="pagadaEn" defaultValue={hoy} min={f.radicadaEn ?? undefined} max={hoy} className="input" required />
              </Field>
              <Field label="Valor pagado" hint="Si es menor al total, la diferencia queda como glosa.">
                <input type="number" name="valorPagado" defaultValue={Number(f.total)} min={0} max={Number(f.total)} step="any" className="input" required />
              </Field>
              <Field label="Observaciones / motivo de glosa">
                <textarea name="observaciones" className="input" placeholder="Ej. glosa por falta de autorización en 2 atenciones" />
              </Field>
              <SubmitButton>Registrar pago</SubmitButton>
            </ActionForm>
          </section>
        )}

        {(f.estado === "emitida" || f.estado === "radicada") && (
          <form action={anularFactura}>
            <input type="hidden" name="id" value={f.id} />
            <button className="text-xs font-semibold text-danger hover:underline">Anular factura (libera las atenciones para refacturar)</button>
          </form>
        )}
      </aside>
    </div>
  );
}

function Dato({ label, valor, nota, tono }: { label: string; valor: string; nota?: string; tono?: string }) {
  return (
    <div className="card p-5">
      <p className="label">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tono ?? ""}`}>{valor}</p>
      {nota && <p className="mt-1 text-xs text-muted">{nota}</p>}
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { requerir } from "@/lib/auth";
import { edadCartera, getPorFacturar, listFacturas, numeroFactura } from "@/lib/facturacion";
import { emitirFactura } from "@/lib/facturacion-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, PageHeader } from "@/components/ui";
import { EstadoFactura } from "@/components/estado-factura";
import { fmtDiaISO, fmtFecha, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Facturación a EPS" };

export default async function FacturacionPage() {
  await requerir("facturacion");
  const [porFacturar, lista] = await Promise.all([getPorFacturar(), listFacturas()]);
  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const sum = (estado: string) => lista.filter(({ f }) => f.estado === estado).reduce((a, { f }) => a + Number(f.total), 0);
  const totalPorFacturar = porFacturar.reduce((a, x) => a + x.total, 0);

  return (
    <div>
      <PageHeader
        title="Facturación a EPS"
        subtitle="Lo que deben las aseguradoras se agrupa en facturas, se radica en la EPS y se cobra. Cada atención se factura una sola vez."
        action={
          <a href={`/exportar/facturas?mes=${mes}`} className="btn-primary">
            Facturas del mes (Excel) <Download size={16} strokeWidth={1.8} />
          </a>
        }
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Resumen label="Por facturar" valor={totalPorFacturar} nota="Atenciones sin factura" />
        <Resumen label="Emitidas sin radicar" valor={sum("emitida")} nota="Llévalas a la EPS: sin radicado no corre el plazo" />
        <Resumen label="En cartera" valor={sum("radicada")} nota="Radicadas, esperando el pago" />
      </div>

      <section className="mb-8 space-y-4">
        <h2 className="section-title">Por facturar</h2>
        <div className="card p-2">
          {porFacturar.length === 0 && <Empty>Nada pendiente: todas las atenciones de EPS ya están facturadas.</Empty>}
          {porFacturar.map((x) => (
            <ActionForm key={x.aseguradoraId} action={emitirFactura} className="fila grid-cols-1 gap-3 lg:grid-cols-[1.2fr_0.8fr_auto_auto_auto]">
              <input type="hidden" name="aseguradoraId" value={x.aseguradoraId} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{x.aseguradora}</span>
                <span className="block text-xs text-muted">
                  {x.n} atenciones · del {fmtDiaISO(x.desde)} al {fmtDiaISO(x.hasta)}
                </span>
              </span>
              <span className="text-sm font-bold tabular-nums">{fmtMoneda(x.total)}</span>
              <input type="date" name="desde" defaultValue={x.desde} max={hoy} className="input h-9 w-auto" aria-label="Desde" required />
              <input type="date" name="hasta" defaultValue={x.hasta < hoy ? x.hasta : hoy} max={hoy} className="input h-9 w-auto" aria-label="Hasta" required />
              <SubmitButton>Emitir factura</SubmitButton>
            </ActionForm>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="section-title">Facturas</h2>
        <div className="card p-2">
          {lista.length === 0 && <Empty>Aún no hay facturas.</Empty>}
          {lista.map(({ f, aseguradora, items }) => {
            const dias = f.estado === "radicada" ? edadCartera(f.radicadaEn) : null;
            return (
              <Link key={f.id} href={`/facturacion/${f.id}`} className="fila md:grid-cols-[120px_1.3fr_1fr_auto_140px]">
                <span className="text-sm font-bold">{numeroFactura(f.consecutivo)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{aseguradora}</span>
                  <span className="block text-xs text-muted">
                    {items} atenciones · {fmtDiaISO(f.periodoDesde)} – {fmtDiaISO(f.periodoHasta)}
                  </span>
                </span>
                <span className="text-xs text-muted">
                  Emitida {fmtFecha(f.emitidaEn)}
                  {dias != null && <span className={`block ${dias > 60 ? "font-semibold text-danger" : ""}`}>Radicada hace {dias} días</span>}
                </span>
                <span className="text-sm font-bold tabular-nums">{fmtMoneda(f.total)}</span>
                <span className="md:text-right">
                  <EstadoFactura estado={f.estado} glosa={f.glosa} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Resumen({ label, valor, nota }: { label: string; valor: number; nota: string }) {
  return (
    <div className="card p-5">
      <p className="label">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{fmtMoneda(valor)}</p>
      <p className="mt-1 text-xs text-muted">{nota}</p>
    </div>
  );
}

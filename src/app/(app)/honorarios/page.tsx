import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { requerir } from "@/lib/auth";
import { getHonorariosMes, mesAnterior, rangoMes } from "@/lib/facturacion";
import { actualizarPorcentaje, liquidarHonorario, pagarHonorario, reabrirHonorario } from "@/lib/facturacion-actions";
import { Empty, PageHeader } from "@/components/ui";
import { fmtFecha, fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Honorarios" };

const NOMBRE_MES = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function HonorariosPage({ searchParams }: PageProps<"/honorarios">) {
  await requerir("honorarios");
  const sp = await searchParams;
  const actual = hoyISO().slice(0, 7);
  // Por defecto, el último mes cerrado: es el que se liquida.
  const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) && sp.mes <= actual ? sp.mes : mesAnterior(actual);
  const cerrado = rangoMes(mes).fin <= new Date();
  const filas = await getHonorariosMes(mes);
  const total = filas.reduce((a, r) => a + Number(r.liquidacion?.h.monto ?? Math.round((r.base * r.pro.porcentajeHonorario) / 100)), 0);
  const siguiente = rangoMes(mes).sig;

  return (
    <div>
      <PageHeader
        title="Honorarios"
        subtitle="Cada profesional cobra un porcentaje de lo facturado por sus atenciones (lo que pagó el paciente más lo que paga la EPS)."
        action={
          <a href={`/exportar/honorarios?mes=${mes}`} className="btn-primary">
            Exportar (Excel) <Download size={16} strokeWidth={1.8} />
          </a>
        }
      />

      <div className="mb-6 flex items-center gap-3">
        <Link href={`/honorarios?mes=${mesAnterior(mes)}`} className="btn-circle" aria-label="Mes anterior">
          <ChevronLeft size={16} />
        </Link>
        <span className="min-w-40 text-center text-lg font-semibold first-letter:uppercase">{NOMBRE_MES.format(new Date(`${mes}-15T12:00:00Z`))}</span>
        {siguiente <= actual ? (
          <Link href={`/honorarios?mes=${siguiente}`} className="btn-circle" aria-label="Mes siguiente">
            <ChevronRight size={16} />
          </Link>
        ) : (
          <span className="size-10" />
        )}
        <span className="ml-auto text-sm text-muted">
          Total del mes <b className="text-ink tabular-nums">{fmtMoneda(total)}</b>
        </span>
      </div>
      {!cerrado && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Este mes aún no termina: los valores son provisionales y no se pueden liquidar.
        </p>
      )}

      <div className="card p-2">
        {filas.length === 0 && <Empty>No hay profesionales activos.</Empty>}
        {filas.map((r) => {
          const l = r.liquidacion;
          const pct = l?.h.porcentaje ?? r.pro.porcentajeHonorario;
          const monto = l ? Number(l.h.monto) : Math.round((r.base * pct) / 100);
          return (
            <div key={r.pro.id} className="fila md:grid-cols-[1.4fr_90px_1fr_120px_1fr_200px]">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{r.pro.nombre}</span>
                <span className="block text-xs text-muted">{r.especialidad}</span>
              </span>
              <span className="text-xs text-muted">{l?.h.atenciones ?? r.atenciones} atenciones</span>
              <span className="text-sm tabular-nums">
                <span className="block text-[11px] text-muted">Base</span>
                {fmtMoneda(l?.h.base ?? r.base)}
              </span>
              {l ? (
                <span className="text-sm font-semibold">{pct}%</span>
              ) : (
                <form action={actualizarPorcentaje} className="flex items-center gap-1">
                  <input type="hidden" name="profesionalId" value={r.pro.id} />
                  <input type="number" name="porcentaje" defaultValue={pct} min={0} max={100} className="input h-8 w-16 px-2" aria-label={`Porcentaje de ${r.pro.nombre}`} />
                  <button className="text-xs font-semibold text-brand">%</button>
                </form>
              )}
              <span className="text-base font-bold tabular-nums">{fmtMoneda(monto)}</span>
              <span className="flex items-center justify-end gap-2">
                {!l && cerrado && r.atenciones > 0 && (
                  <form action={liquidarHonorario}>
                    <input type="hidden" name="mes" value={mes} />
                    <input type="hidden" name="profesionalId" value={r.pro.id} />
                    <button className="btn-primary h-8 px-3 text-xs">Liquidar</button>
                  </form>
                )}
                {!l && (!cerrado || r.atenciones === 0) && <span className="text-xs text-muted">{r.atenciones === 0 ? "Sin atenciones" : "Provisional"}</span>}
                {l && !l.h.egresoId && (
                  <>
                    <form action={reabrirHonorario}>
                      <input type="hidden" name="id" value={l.h.id} />
                      <button className="text-xs font-semibold text-muted hover:text-danger">Reabrir</button>
                    </form>
                    <form action={pagarHonorario}>
                      <input type="hidden" name="id" value={l.h.id} />
                      <button className="btn-primary h-8 px-3 text-xs">Pagar</button>
                    </form>
                  </>
                )}
                {l?.h.egresoId && l.pagadoEn && (
                  <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Pagado {fmtFecha(l.pagadoEn)}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted">
        Liquidar congela la base y el porcentaje del mes. Pagar registra un egreso de honorarios por transferencia en la sede actual (no sale de la caja).
      </p>
    </div>
  );
}

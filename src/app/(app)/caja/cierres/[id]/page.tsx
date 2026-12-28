import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { puedeOperarEnSede } from "@/lib/sede";
import { cobrosDeCaja, resumenCaja } from "@/lib/caja";
import { CATEGORIAS_EGRESO, DENOMINACIONES, type Conteo } from "@/lib/arqueo";
import { PageHeader } from "@/components/ui";
import { Diferencia } from "@/components/diferencia";
import { fmtFecha, fmtMoneda, horaHHMM } from "@/lib/fechas";

export const metadata: Metadata = { title: "Cierre de caja" };

const METODO: Record<string, string> = { saldo: "Saldo a favor", efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Transferencia", seguro: "Registro histórico" };

export default async function CierreDetallePage({ params }: PageProps<"/caja/cierres/[id]">) {
  await connection();
  const u = await requerir("caja");
  const verIngresos = puede(u.rol, "verIngresos");
  const { id } = await params;
  const r = await resumenCaja(Number(id));
  if (!r || !r.c.cerradaEn || !(await puedeOperarEnSede(r.c.sedeId))) notFound();
  // Quien cerró la caja ve su conteo y si cuadró; los cobros y lo esperado, sólo la administración.
  if (!verIngresos && r.c.cerradaPor !== u.id) notFound();
  const cobros = await cobrosDeCaja(r.c.id);
  const conteo: Conteo = r.c.conteo ? JSON.parse(r.c.conteo) : {};
  const esperado = Number(r.c.efectivoEsperado);
  const contado = Number(r.c.efectivoContado);

  return (
    <div className="max-w-4xl space-y-6">
      <Link href={verIngresos ? "/caja/cierres" : "/caja"} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand">
        <ArrowLeft size={15} /> {verIngresos ? "Cierres de caja" : "Volver a caja"}
      </Link>
      <PageHeader
        title={`Cierre de caja · ${fmtFecha(r.c.abiertaEn)}`}
        subtitle={`Abrió ${r.abrio} a las ${horaHHMM(r.c.abiertaEn)} · cerró ${r.cerro} a las ${horaHHMM(r.c.cerradaEn)}`}
      />

      <div className={`grid gap-4 ${verIngresos ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
        {verIngresos && <div className="card p-5">
          <p className="text-xs text-muted">Efectivo esperado</p>
          <p className="text-xl font-bold tabular-nums">{fmtMoneda(esperado)}</p>
          <p className="mt-1 text-[11px] text-muted">
            base {fmtMoneda(r.base)} + cobros {fmtMoneda(r.efectivoCobrado)} − egresos {fmtMoneda(r.egresosEfectivo)}
          </p>
        </div>}
        <div className="card p-5">
          <p className="text-xs text-muted">Efectivo contado</p>
          <p className="text-xl font-bold tabular-nums">{fmtMoneda(contado)}</p>
        </div>
        {verIngresos && <div className="card flex flex-col justify-between p-5">
          <p className="text-xs text-muted">Resultado</p>
          <div>
            <Diferencia valor={contado - esperado} />
          </div>
        </div>}
      </div>
      {r.c.observaciones && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Observaciones: {r.c.observaciones}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        {verIngresos && <section className="space-y-3">
          <h2 className="section-title">Cobros ({cobros.length})</h2>
          <div className="card p-2 text-sm">
            {cobros.map(({ p, paciente }) => (
              <div key={p.id} className="fila grid-cols-[1fr_auto] md:grid-cols-[1.4fr_auto_auto]">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{paciente}</span>
                  <span className="block truncate text-xs text-muted">{p.concepto}</span>
                </span>
                <span className="hidden text-xs text-muted md:block">{METODO[p.metodo]}</span>
                <span className="font-bold tabular-nums">{fmtMoneda(Number(p.monto))}</span>
              </div>
            ))}
            {cobros.length === 0 && <p className="p-4 text-muted">Sin cobros.</p>}
          </div>
          {r.egresos.length > 0 && (
            <>
              <h2 className="section-title pt-2">Egresos ({r.egresos.length})</h2>
              <div className="card p-2 text-sm">
                {r.egresos.map((e) => (
                  <div key={e.id} className="fila grid-cols-[1fr_auto]">
                    <span>
                      <span className="block font-semibold">{e.concepto}</span>
                      <span className="block text-xs text-muted">{CATEGORIAS_EGRESO[e.categoria]}</span>
                    </span>
                    <span className="font-bold tabular-nums text-danger">−{fmtMoneda(Number(e.monto))}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>}

        <section className="space-y-3">
          <h2 className="section-title">Conteo</h2>
          <div className="card space-y-1.5 p-5 text-sm">
            {DENOMINACIONES.filter((d) => conteo[d]).map((d) => (
              <div key={d} className="flex justify-between tabular-nums">
                <span className="text-muted">
                  {conteo[d]} × {fmtMoneda(d)}
                </span>
                <span>{fmtMoneda(d * conteo[d]!)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-2 font-bold tabular-nums">
              <span>Total</span>
              <span>{fmtMoneda(contado)}</span>
            </div>
          </div>
          {verIngresos && r.porMetodo
            .filter((p) => p.metodo !== "efectivo")
            .map((p) => (
              <p key={p.metodo} className="flex justify-between px-1 text-xs text-muted">
                <span>
                  {METODO[p.metodo]} ({p.n})
                </span>
                <b className="text-ink">{fmtMoneda(p.total)}</b>
              </p>
            ))}
        </section>
      </div>
    </div>
  );
}

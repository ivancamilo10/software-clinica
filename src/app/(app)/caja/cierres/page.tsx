import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { listCajasAnteriores } from "@/lib/anterior";
import { listCierres } from "@/lib/caja";
import { finDeMes, moverMes, nombreMes } from "@/lib/tablero";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDiaISO, fmtFecha, fmtMoneda, horaHHMM, hoyISO } from "@/lib/fechas";
import { Diferencia } from "@/components/diferencia";

export const metadata: Metadata = { title: "Cierres de caja" };

export default async function CierresPage({ searchParams }: PageProps<"/caja/cierres">) {
  await connection();
  await requerir("verIngresos");
  const sede = await requerirSede();
  const sp = await searchParams;
  const actual = hoyISO().slice(0, 7);
  const mes = typeof sp.mes === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(sp.mes) && sp.mes <= actual ? sp.mes : actual;
  const [cierres, anteriores] = await Promise.all([listCierres(sede.id, mes), listCajasAnteriores(sede.id, `${mes}-01`, finDeMes(mes))]);
  const total = cierres.reduce((s, x) => s + x.cobrado, 0) + anteriores.reduce((s, x) => s + Number(x.recaudado), 0);
  const n = cierres.length + anteriores.length;

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/caja" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand">
        <ArrowLeft size={15} /> Volver a caja
      </Link>
      <PageHeader title="Cierres de caja" subtitle={`Cajas cerradas de ${sede.nombre}, mes por mes. Cada cierre queda guardado tal como se contó.`} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <Link href={`/caja/cierres?mes=${moverMes(mes, -1)}`} className="btn-circle" aria-label="Mes anterior">
            <ArrowLeft size={16} />
          </Link>
          <h2 className="min-w-44 text-center text-lg font-semibold first-letter:uppercase">{nombreMes(mes)}</h2>
          {mes < actual && (
            <Link href={`/caja/cierres?mes=${moverMes(mes, 1)}`} className="btn-circle" aria-label="Mes siguiente">
              <ArrowRight size={16} />
            </Link>
          )}
        </div>
        {n > 0 && (
          <p className="text-sm text-muted">
            <b className="text-lg font-semibold tabular-nums text-ink">{fmtMoneda(total)}</b> en {n} {n === 1 ? "caja" : "cajas"}
          </p>
        )}
      </div>

      {(n === 0 || cierres.length > 0) && (
        <div className="card p-2">
          {n === 0 && <Empty>No hay cajas cerradas en este mes.</Empty>}
          {cierres.map(({ c, abrio, cerro, diferencia, cobrado }) => (
            <Link key={c.id} href={`/caja/cierres/${c.id}`} className="fila grid-cols-[1fr_auto] md:grid-cols-[1.3fr_1fr_1fr_auto]">
              <span>
                <span className="block text-sm font-semibold">{fmtFecha(c.abiertaEn)}</span>
                <span className="block text-xs text-muted">
                  {horaHHMM(c.abiertaEn)}–{c.cerradaEn ? horaHHMM(c.cerradaEn) : ""} · {abrio}
                  {cerro && cerro !== abrio ? ` / ${cerro}` : ""}
                </span>
              </span>
              <span className="hidden text-xs text-muted md:block">
                Cobrado <b className="text-ink">{fmtMoneda(cobrado)}</b>
              </span>
              <span className="hidden text-xs text-muted md:block">
                Contado <b className="text-ink">{fmtMoneda(Number(c.efectivoContado))}</b>
              </span>
              <Diferencia valor={diferencia} />
            </Link>
          ))}
        </div>
      )}

      {anteriores.length > 0 && (
        <section className="space-y-3" aria-labelledby="anteriores">
          <div>
            <h2 id="anteriores" className="section-title">
              Del software anterior
            </h2>
            <p className="text-sm text-muted">Traen el total recaudado; no el medio de pago ni el conteo de billetes.</p>
          </div>
          <ul className="card p-2">
            {anteriores.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 rounded-lg px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold first-letter:uppercase">{fmtDiaISO(c.fecha)}</span>
                  <span className="block truncate text-xs text-muted">
                    {c.responsable}, {c.cerradaEn ? `cerrada el ${fmtFecha(c.cerradaEn)} a las ${horaHHMM(c.cerradaEn)}` : "seguía abierta al traerla"}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{fmtMoneda(c.recaudado)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

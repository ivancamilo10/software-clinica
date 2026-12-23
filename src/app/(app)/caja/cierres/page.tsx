import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { listCierres } from "@/lib/caja";
import { Empty, PageHeader } from "@/components/ui";
import { fmtFecha, fmtMoneda, horaHHMM } from "@/lib/fechas";
import { Diferencia } from "@/components/diferencia";

export const metadata: Metadata = { title: "Cierres de caja" };

export default async function CierresPage() {
  await connection();
  await requerir("verIngresos");
  const sede = await requerirSede();
  const cierres = await listCierres(sede.id);

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/caja" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand">
        <ArrowLeft size={15} /> Volver a caja
      </Link>
      <PageHeader title="Cierres de caja" subtitle={`Historial de arqueos de ${sede.nombre}. Cada cierre queda guardado tal como se contó.`} />
      <div className="card p-2">
        {cierres.length === 0 && <Empty>Todavía no hay cierres.</Empty>}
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
    </div>
  );
}

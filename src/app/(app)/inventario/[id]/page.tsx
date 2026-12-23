import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { getKardex, TIPOS_MOVIMIENTO } from "@/lib/inventario";
import { Cifra, Empty, PageHeader } from "@/components/ui";
import { fmtFechaHora, fmtMoneda } from "@/lib/fechas";

export const metadata: Metadata = { title: "Kardex" };

export default async function KardexPage({ params }: PageProps<"/inventario/[id]">) {
  await requerir("inventario");
  const sede = await requerirSede();
  const k = await getKardex(Number((await params).id) || 0, sede.id);
  if (!k) notFound();
  const { p, movs } = k;
  const stock = movs[0]?.saldo ?? 0;
  return (
    <div className="max-w-5xl">
      <Link href="/inventario" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft size={15} /> Productos
      </Link>
      <PageHeader title={p.nombre} subtitle={`Kardex en ${sede.nombre}: cada entrada y salida, con el saldo que dejó.`} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cifra k="Existencias" v={stock} sub={`Mínimo ${p.stockMinimo}`} tono={stock <= p.stockMinimo ? "alerta" : undefined} />
        <Cifra k="Precio de venta" v={fmtMoneda(p.precio)} sub={p.exentoIva ? "Sin IVA" : `IVA ${p.ivaPorcentaje} % incluido`} />
        <Cifra k="Costo" v={fmtMoneda(p.costo)} />
        <Cifra k="Valor en estante" v={fmtMoneda(stock * Number(p.costo))} sub="A precio de costo" />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              {["Fecha", "Movimiento", "Detalle", "Entra", "Sale", "Saldo"].map((h, i) => (
                <th key={h} className={`px-4 py-3 font-medium ${i > 2 ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {movs.map(({ m, usuario, saldo, paciente }) => (
              <tr key={m.id} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-4 py-2.5">{fmtFechaHora(m.fecha)}</td>
                <td className="px-4 py-2.5 font-medium">{TIPOS_MOVIMIENTO[m.tipo as keyof typeof TIPOS_MOVIMIENTO] ?? m.tipo}</td>
                <td className="px-4 py-2.5 text-muted">{[m.nota, m.lote && `lote ${m.lote}`, m.venceEn && `vence ${m.venceEn}`, paciente && `atención de ${paciente}`, usuario].filter(Boolean).join(", ")}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-success">{m.cantidad > 0 ? m.cantidad : ""}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-danger">{m.cantidad < 0 ? -m.cantidad : ""}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{saldo}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {movs.length === 0 && <Empty>Este producto aún no tiene movimientos en {sede.nombre}.</Empty>}
      </div>
    </div>
  );
}

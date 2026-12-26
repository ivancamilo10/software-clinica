import Link from "next/link";
import { AreaMeses } from "@/components/ui/charts";
import type { MesAnterior } from "@/lib/anterior";
import { fmtMoneda } from "@/lib/fechas";
import { nombreMes } from "@/lib/tablero";

/** Lo que se trajo del software anterior: ventas de cada mes y, donde las hay, las citas por estado. */
export function HistorialAnterior({ meses, verIngresos }: { meses: MesAnterior[]; verIngresos: boolean }) {
  const conCitas = meses.filter((m) => m.citas);
  const total = meses.reduce((s, m) => s + m.ingresos, 0);
  if (!conCitas.length && !(verIngresos && total)) return null;
  const mejor = meses.reduce((a, b) => (b.ingresos > a.ingresos ? b : a));
  const corto = (mes: string) => `${nombreMes(mes, false)} ${mes.slice(2, 4)}`;
  return (
    <section className="mt-6 space-y-4" aria-labelledby="historial">
      <div>
        <h2 id="historial" className="section-title">
          Historial del software anterior
        </h2>
        <p className="text-sm text-muted">No cambia con las fechas de arriba.</p>
      </div>
      {verIngresos && total > 0 && (
        <div className="card p-5">
          <h3 className="font-semibold">Ventas por mes</h3>
          <p className="mb-4 text-sm text-muted">
            <b className="font-semibold text-ink">{fmtMoneda(total)}</b> entre {nombreMes(meses[0].mes)} y {nombreMes(meses.at(-1)!.mes)}. El mejor mes fue {nombreMes(mejor.mes)}, con {fmtMoneda(mejor.ingresos)}.{" "}
            <Link href={`/caja/cierres?mes=${meses.at(-1)!.mes}`} className="font-semibold text-brand hover:underline">
              Ver las cajas
            </Link>
          </p>
          <AreaMeses etiqueta="Ventas por mes del software anterior" series={[{ k: "ventas", nombre: "Ventas", color: "#0f62fe" }]} datos={meses.map((m) => ({ x: corto(m.mes), titulo: nombreMes(m.mes), v: { ventas: m.ingresos } }))} />
        </div>
      )}
      {conCitas.length > 0 && (
        <div className="card overflow-x-auto p-5">
          <h3 className="mb-3 font-semibold">Citas por estado</h3>
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="text-left text-muted">
                {["Mes", "Total", "Atendidas", "Llegaron", "Confirmadas", "Sin confirmar", "No llegaron", "Suspendidas"].map((t, i) => (
                  <th key={t} className={`py-2 font-medium ${i ? "pl-4 text-right" : ""}`}>
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {conCitas.toReversed().map((m) => (
                <tr key={m.mes} className="border-t border-line">
                  <td className="py-2.5 font-semibold first-letter:uppercase">{nombreMes(m.mes)}</td>
                  {[m.citas, m.atendidas, m.llegaron, m.confirmadas, m.sinConfirmar, m.ausentes, m.suspendidas].map((v, i) => (
                    <td key={i} className="py-2.5 pl-4 text-right">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

import Link from "next/link";
import { Empty } from "@/components/ui";
import { AreaMeses, Barras, Columnas, Dona } from "@/components/ui/charts";
import { fmtMoneda, hoyISO } from "@/lib/fechas";
import { METODOS } from "@/lib/informe-mensual";
import { SERIES_CITAS } from "@/lib/series";
import { getFinanzas, nombreMes } from "@/lib/tablero";

/** Cómo va la consulta en dinero y pacientes. Sólo se pinta para quien tiene permiso de ver ingresos. */
export async function TableroAdmin({ sedeId }: { sedeId: number }) {
  const mes = hoyISO().slice(0, 7);
  const { meses, metodos, servicios } = await getFinanzas(mes, 6, sedeId);
  const a = meses.at(-1)!;
  const titulo = nombreMes(mes).split(" ")[0];
  // Lo cargado del software anterior trae el total, no el medio de pago ni el servicio.
  const sinDetalle = a.ingresos ? "Lo registrado hasta ahora viene de las cajas anteriores, que sólo traen el total. Aquí saldrá el detalle de lo que cobres con este software." : "Aún no hay cobros este mes.";
  return (
    <section className="space-y-4" aria-label="Cómo va la consulta">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Cómo va la consulta</h2>
        <div className="flex gap-5 text-sm font-semibold text-brand">
          <Link href="/indicadores" className="hover:underline">
            Ver indicadores
          </Link>
          <Link href="/informe-mensual" className="hover:underline">
            Informe mensual
          </Link>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="card p-5">
          <h3 className="font-semibold">Ingresos y gastos</h3>
          <p className="mb-4 text-sm text-muted">
            En {titulo} van <b className="font-semibold text-ink">{fmtMoneda(a.ingresos)}</b> cobrados y {fmtMoneda(a.gastos)} en gastos.
          </p>
          <AreaMeses
            etiqueta="Ingresos y gastos de los últimos seis meses"
            series={[
              { k: "ingresos", nombre: "Ingresos", color: "#0f62fe" },
              { k: "gastos", nombre: "Gastos", color: "#d97706" },
            ]}
            datos={meses.map((m) => ({ x: nombreMes(m.mes, false), titulo: nombreMes(m.mes), v: { ingresos: m.ingresos, gastos: m.gastos } }))}
          />
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Cómo pagaron en {titulo}</h3>
          {metodos.length ? <Dona etiqueta={`Medios de pago de ${titulo}`} centro="cobrado" datos={Object.keys(METODOS).flatMap((k, i) => metodos.filter((m) => m.metodo === k).map((m) => ({ nombre: METODOS[k], v: m.v, serie: i })))} /> : <Empty>{sinDetalle}</Empty>}
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Citas por mes</h3>
          <Columnas etiqueta="Citas atendidas e inasistencias por mes" eje="Mes" series={SERIES_CITAS.filter((s) => s.k !== "otras")} datos={meses.map((m) => ({ x: nombreMes(m.mes, false), titulo: nombreMes(m.mes), v: { atendidas: m.atendidas, ausentes: m.ausentes } }))} />
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Lo que más generó en {titulo}</h3>
          {servicios.length ? <Barras datos={servicios.map((s) => ({ nombre: s.nombre, v: s.v, texto: fmtMoneda(s.v), sub: s.n ? `${s.n} ${s.n === 1 ? "atención" : "atenciones"}` : undefined }))} /> : <Empty>{sinDetalle}</Empty>}
        </div>
      </div>
    </section>
  );
}

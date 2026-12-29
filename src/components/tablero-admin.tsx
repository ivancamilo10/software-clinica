import Link from "next/link";
import type { ReactNode } from "react";
import { AreaMeses, Barras, Columnas, Dona, SinDatosGrafico } from "@/components/ui/charts";
import { Banknote, CalendarCheck, ChartBar, CreditCard, Sparkles } from "@/components/iconos";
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
    <section className="space-y-5" aria-label="Cómo va la consulta">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
            <Sparkles size={13} /> Resumen ejecutivo
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">Cómo va la consulta</h2>
          <p className="mt-1 text-sm text-muted">Finanzas y actividad de la sede, en un solo vistazo.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/indicadores" className="hover:underline">
            <span className="btn-ghost min-h-9 px-3 text-[13px]">Ver indicadores</span>
          </Link>
          <Link href="/informe-mensual" className="hover:underline">
            <span className="btn-ghost min-h-9 px-3 text-[13px]">Informe mensual</span>
          </Link>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(360px,1fr)]">
        <TarjetaGrafico icono={Banknote} categoria="FINANZAS" titulo="Ingresos y gastos" detalle="Comparativo mensual de los últimos seis meses" periodo={titulo}>
          <div className="mb-5 grid grid-cols-2 gap-3">
            <DatoGrafico etiqueta="Ingresos cobrados" valor={fmtMoneda(a.ingresos)} tono="brand" />
            <DatoGrafico etiqueta="Gastos registrados" valor={fmtMoneda(a.gastos)} tono="ambar" />
          </div>
          <AreaMeses
            etiqueta="Ingresos y gastos de los últimos seis meses"
            series={[
              { k: "ingresos", nombre: "Ingresos", color: "#0f62fe" },
              { k: "gastos", nombre: "Gastos", color: "#d97706" },
            ]}
            datos={meses.map((m) => ({ x: nombreMes(m.mes, false), titulo: nombreMes(m.mes), v: { ingresos: m.ingresos, gastos: m.gastos } }))}
          />
        </TarjetaGrafico>
        <TarjetaGrafico icono={CreditCard} categoria="RECAUDO" titulo={`Medios de pago · ${titulo}`} detalle="Distribución de los cobros recibidos" periodo="ESTE MES">
          {metodos.length ? <Dona etiqueta={`Medios de pago de ${titulo}`} centro="cobrado" datos={Object.keys(METODOS).flatMap((k, i) => metodos.filter((m) => m.metodo === k).map((m) => ({ nombre: METODOS[k], v: m.v, serie: i })))} /> : <SinDatosGrafico titulo="Aún no hay cobros" detalle={sinDetalle} icono={CreditCard} />}
        </TarjetaGrafico>
        <TarjetaGrafico icono={CalendarCheck} categoria="AGENDA" titulo="Citas por mes" detalle="Atendidas frente a inasistencias" periodo="6 MESES">
          <Columnas etiqueta="Citas atendidas e inasistencias por mes" eje="Mes" series={SERIES_CITAS.filter((s) => s.k !== "otras")} datos={meses.map((m) => ({ x: nombreMes(m.mes, false), titulo: nombreMes(m.mes), v: { atendidas: m.atendidas, ausentes: m.ausentes } }))} />
        </TarjetaGrafico>
        <TarjetaGrafico icono={ChartBar} categoria="SERVICIOS" titulo={`Mayor aporte · ${titulo}`} detalle="Servicios con más ingresos en el período" periodo="ESTE MES">
          {servicios.length ? <Barras datos={servicios.map((s) => ({ nombre: s.nombre, v: s.v, texto: fmtMoneda(s.v), sub: s.n ? `${s.n} ${s.n === 1 ? "atención" : "atenciones"}` : undefined }))} /> : <SinDatosGrafico titulo="Sin servicios cobrados" detalle={sinDetalle} icono={ChartBar} />}
        </TarjetaGrafico>
      </div>
    </section>
  );
}

function TarjetaGrafico({ icono: Icono, categoria, titulo, detalle, periodo, children }: { icono: typeof Banknote; categoria: string; titulo: string; detalle: string; periodo: string; children: ReactNode }) {
  return (
    <article className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.32),0_2px_8px_-5px_rgba(15,23,42,0.18)] transition duration-200 hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-[0_18px_38px_-20px_rgba(15,23,42,0.36),0_4px_12px_-6px_rgba(15,23,42,0.2)] sm:p-6">
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand via-acento to-brand/20" />
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-50 to-white text-brand ring-1 ring-brand/10 shadow-sm">
            <Icono size={19} />
          </span>
          <span className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{categoria}</span>
          <h3 className="mt-0.5 truncate text-[16px] font-semibold tracking-tight text-ink">{titulo}</h3>
            <span className="mt-0.5 block text-xs text-muted">{detalle}</span>
          </span>
        </div>
        <span className="shrink-0 rounded-full border border-line bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-muted">{periodo}</span>
      </header>
      {children}
    </article>
  );
}

function DatoGrafico({ etiqueta, valor, tono }: { etiqueta: string; valor: string; tono: "brand" | "ambar" }) {
  return (
    <div className={`rounded-xl border px-3.5 py-3 ${tono === "brand" ? "border-brand/10 bg-gradient-to-br from-brand-50/80 to-white" : "border-amber-200/60 bg-gradient-to-br from-amber-50/70 to-white"}`}>
      <p className="flex items-center gap-2 text-xs font-medium text-muted">
        <span className={`size-2 rounded-full ${tono === "brand" ? "bg-brand" : "bg-amber-500"}`} />
        {etiqueta}
      </p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight text-ink tabular-nums">{valor}</p>
    </div>
  );
}

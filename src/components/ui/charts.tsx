"use client";

/**
 * Gráficos de la aplicación sobre Recharts (https://github.com/recharts/recharts, licencia MIT).
 * Los colores van en orden fijo y están validados para daltonismo sobre blanco. Cada gráfico trae su tabla.
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useId } from "react";
import { ChartBar, CreditCard } from "@/components/iconos";
import { fmtMoneda } from "@/lib/fechas";

export const SERIE = ["#0f62fe", "#0d9488", "#d97706", "#8a4fd3"] as const;

type Serie = { k: string; nombre: string; color: string };
type Punto = { x: string; titulo: string; v: Record<string, number> };
type Formato = "numero" | "usd" | "cop";

const formatos: Record<Formato, (n: number) => string> = {
  numero: (n) => n.toLocaleString("es-CO"),
  usd: (n) => `US$ ${n.toLocaleString("es-CO", { maximumFractionDigits: 4 })}`,
  cop: (n) => fmtMoneda(n),
};
/** Números cortos para el eje: 12,5 M o 800 mil. */
const corto: Record<Formato, (n: number) => string> = {
  numero: formatos.numero,
  usd: (n) => n.toLocaleString("es-CO", { maximumFractionDigits: 3 }),
  cop: (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n)),
};

const ejes = { tickLine: false, axisLine: false, tick: { fill: "#64748b", fontSize: 12 }, tickMargin: 12 } as const;

export function SinDatosGrafico({ titulo, detalle, icono = "grafico" }: { titulo: string; detalle: string; icono?: "grafico" | "pagos" }) {
  const Icono = icono === "pagos" ? CreditCard : ChartBar;
  return (
    <div className="relative flex min-h-56 flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300/80 bg-gradient-to-br from-slate-50 via-white to-brand-50/50 px-5 py-8 text-center">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)", backgroundSize: "32px 32px", maskImage: "linear-gradient(to bottom, black, transparent 85%)" }} />
      <span className="relative grid size-12 place-items-center rounded-2xl border border-white bg-white text-brand shadow-[0_8px_20px_-10px_rgba(15,98,254,0.5)] ring-1 ring-brand/10">
        <Icono size={21} />
      </span>
      <p className="relative mt-3 text-sm font-semibold text-ink">{titulo}</p>
      <p className="relative mt-1 max-w-[34ch] text-xs leading-relaxed text-muted">{detalle}</p>
    </div>
  );
}

function Leyenda({ series }: { series: Serie[] }) {
  if (series.length < 2) return null;
  return (
    <figcaption className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
      {series.map((s) => (
        <span key={s.k} className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-full ring-2 ring-white shadow-sm" style={{ background: s.color }} /> {s.nombre}
        </span>
      ))}
    </figcaption>
  );
}

/** Cuadro que aparece al pasar el cursor o al recorrer el gráfico con las flechas. */
function Detalle({ active, payload, series, formato }: { active?: boolean; payload?: readonly { payload?: unknown }[]; series: Serie[]; formato: Formato }) {
  const d = payload?.[0]?.payload as Punto | undefined;
  if (!active || !d) return null;
  return (
    <div className="min-w-44 rounded-xl border border-line bg-white px-3.5 py-3 text-[13px] shadow-[var(--shadow-float)]">
      <p className="mb-2 border-b border-line pb-2 font-semibold capitalize text-ink">{d.titulo}</p>
      {series.map((s) => (
        <p key={s.k} className="flex items-center justify-between gap-5 py-0.5">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-full" style={{ background: s.color }} /> {s.nombre}
          </span>
          <b className="font-semibold tabular-nums">{formatos[formato](d.v[s.k] ?? 0)}</b>
        </p>
      ))}
    </div>
  );
}

function Tabla({ datos, series, formato, eje }: { datos: Punto[]; series: Serie[]; formato: Formato; eje: string }) {
  return (
    <details className="mt-3 border-t border-line/80 pt-3 text-sm">
      <summary className="inline-flex min-h-8 cursor-pointer items-center rounded-lg px-2 text-[13px] font-semibold text-brand transition hover:bg-brand-50">Ver datos en tabla</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 pr-4 font-medium">{eje}</th>
              {series.map((s) => (
                <th key={s.k} className="py-1 pr-4 text-right font-medium">
                  {s.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {datos.map((d) => (
              <tr key={d.titulo} className="border-t border-line">
                <td className="py-1 pr-4 first-letter:uppercase">{d.titulo}</td>
                {series.map((s) => (
                  <td key={s.k} className="py-1 pr-4 text-right">
                    {formatos[formato](d.v[s.k] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const TAMANO = { width: 640, height: 288 }; // tamaño inicial, antes de medir la pantalla

/** Dinero mes a mes: líneas con relleno difuminado. */
export function AreaMeses({ datos, series, etiqueta, formato = "cop", eje = "Mes" }: { datos: Punto[]; series: Serie[]; etiqueta: string; formato?: Formato; eje?: string }) {
  const id = useId().replace(/:/g, "");
  const tieneDatos = datos.some((d) => series.some((s) => (d.v[s.k] ?? 0) > 0));
  return (
    <figure aria-label={etiqueta}>
      <Leyenda series={series} />
      {tieneDatos ? <div className="h-72 sm:h-80">
        <ResponsiveContainer initialDimension={TAMANO}>
          <AreaChart data={datos} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.k} id={`${id}-relleno-${s.k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="0.7" stopColor={s.color} stopOpacity={0.06} />
                  <stop offset="1" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 5" />
            <XAxis dataKey="x" {...ejes} padding={{ left: 12, right: 12 }} />
            <YAxis {...ejes} width={64} tickFormatter={corto[formato]} />
            <Tooltip cursor={{ stroke: "#94a3b8", strokeDasharray: "4 4" }} content={(p) => <Detalle active={p.active} payload={p.payload} series={series} formato={formato} />} />
            {series.map((s) => (
              <Area key={s.k} dataKey={(d: Punto) => d.v[s.k] ?? 0} name={s.nombre} type="monotone" stroke={s.color} strokeWidth={2.5} fill={`url(#${id}-relleno-${s.k})`} dot={false} activeDot={{ r: 5, fill: s.color, stroke: "#fff", strokeWidth: 3 }} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div> : <SinDatosGrafico titulo="Sin actividad registrada" detalle="Los ingresos y gastos aparecerán aquí cuando se registren movimientos." />}
      <Tabla datos={datos} series={series} formato={formato} eje={eje} />
    </figure>
  );
}

/** Columnas apiladas por día o por mes. */
export function Columnas({ datos, series, etiqueta, formato = "numero", eje = "Día" }: { datos: Punto[]; series: Serie[]; etiqueta: string; formato?: Formato; eje?: string }) {
  const tieneDatos = datos.some((d) => series.some((s) => (d.v[s.k] ?? 0) > 0));
  return (
    <figure aria-label={etiqueta}>
      <Leyenda series={series} />
      {tieneDatos ? <div className="h-72 sm:h-80">
        <ResponsiveContainer initialDimension={TAMANO}>
          <BarChart data={datos} margin={{ top: 12, right: 8, left: 4, bottom: 4 }} maxBarSize={34} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 5" />
            <XAxis dataKey="titulo" tickFormatter={(_, i) => datos[i]?.x ?? ""} {...ejes} minTickGap={14} />
            <YAxis {...ejes} width={formato === "numero" ? 42 : 64} allowDecimals={formato !== "numero"} tickFormatter={corto[formato]} />
            <Tooltip cursor={{ fill: "#f1f5f9", opacity: 0.75 }} content={(p) => <Detalle active={p.active} payload={p.payload} series={series} formato={formato} />} />
            {series.map((s) => (
              <Bar key={s.k} dataKey={(d: Punto) => d.v[s.k] ?? 0} name={s.nombre} stackId="total" fill={s.color} stroke="#fff" strokeWidth={1.5} radius={4} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div> : <SinDatosGrafico titulo="Aún no hay citas para comparar" detalle="La actividad por mes se mostrará en este gráfico cuando haya citas registradas." />}
      <Tabla datos={datos} series={series} formato={formato} eje={eje} />
    </figure>
  );
}

/** Partes de un total (hasta cuatro). `serie` fija el color de cada parte aunque falte otra. */
export function Dona({ datos, etiqueta, centro, formato = "cop" }: { datos: { nombre: string; v: number; serie: number; color?: string }[]; etiqueta: string; centro: string; formato?: Formato }) {
  const total = datos.reduce((a, d) => a + d.v, 0);
  return (
    <figure aria-label={etiqueta} className="flex flex-wrap items-center justify-center gap-6">
      <div className="relative size-48 shrink-0">
        <ResponsiveContainer initialDimension={{ width: 192, height: 192 }}>
          <PieChart>
            <Pie data={datos.map((d) => ({ ...d, fill: d.color ?? SERIE[d.serie] }))} dataKey="v" nameKey="nombre" innerRadius="70%" outerRadius="96%" paddingAngle={3} cornerRadius={5} stroke="none" startAngle={90} endAngle={-270} />
            <Tooltip formatter={(value) => formatos[formato](Number(value ?? 0))} contentStyle={{ border: "1px solid #e2e8f0", borderRadius: 12, boxShadow: "0 18px 40px -16px rgb(15 23 42 / 0.28)", fontSize: 13 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <b className="text-lg font-semibold tabular-nums">{corto[formato](total)}</b>
          <span className="text-[13px] text-muted">{centro}</span>
        </div>
      </div>
      <figcaption className="min-w-44 flex-1">
        <ul className="space-y-2.5 text-sm">
          {datos.map((d) => (
            <li key={d.nombre} className="flex items-start gap-2">
              <span className="mt-0.5 size-2.5 shrink-0 rounded-full ring-2 ring-white shadow-sm" style={{ background: d.color ?? SERIE[d.serie] }} />
              <span className="flex-1">
                <span className="flex justify-between gap-3">
                  {d.nombre} <span className="tabular-nums text-muted">{total > 0 ? Math.round((d.v / total) * 100) : 0} %</span>
                </span>
                <b className="font-semibold tabular-nums">{formatos[formato](d.v)}</b>
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

/** Barras horizontales de una sola medida, con el valor al final. */
export function Barras({ datos, max }: { datos: { nombre: string; v: number; texto: string; sub?: string }[]; max?: number }) {
  const tope = Math.max(max ?? Math.max(...datos.map((d) => d.v), 0), 0.000001);
  return (
    <ul className="space-y-4">
      {datos.map((d) => (
        <li key={d.nombre} title={d.sub ? `${d.nombre}: ${d.texto}, ${d.sub}` : `${d.nombre}: ${d.texto}`}>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="truncate font-medium text-ink">{d.nombre}</span>
            <b className="shrink-0 text-[13px] font-semibold tabular-nums text-ink">{d.texto}</b>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-well">
            <div
              role="progressbar"
              aria-label={d.nombre}
              aria-valuenow={Math.min(tope, Math.max(0, d.v))}
              aria-valuemin={0}
              aria-valuemax={Math.max(0, tope)}
              className="h-full rounded-full bg-gradient-to-r from-brand to-acento transition-[width] duration-500"
              style={{ width: `${Math.max(0.5, Math.min(100, (d.v / tope) * 100))}%` }}
            />
          </div>
          {d.sub && <p className="mt-1 text-xs text-muted">{d.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

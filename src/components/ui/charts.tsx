"use client";

/**
 * Gráficos de la aplicación sobre Recharts (https://github.com/recharts/recharts, licencia MIT).
 * Los colores van en orden fijo y están validados para daltonismo sobre blanco. Cada gráfico trae su tabla.
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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

const ejes = { tickLine: false, axisLine: false, tick: { fill: "#475569", fontSize: 12 } } as const;
const cuadricula = <CartesianGrid vertical={false} stroke="#e2e8f0" />;

function Leyenda({ series }: { series: Serie[] }) {
  if (series.length < 2) return null;
  return (
    <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
      {series.map((s) => (
        <span key={s.k} className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm" style={{ background: s.color }} /> {s.nombre}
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
    <div className="rounded-lg bg-white px-3 py-2 text-[13px] shadow-[var(--shadow-float)]">
      <p className="font-semibold first-letter:uppercase">{d.titulo}</p>
      {series.map((s) => (
        <p key={s.k} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} /> {s.nombre}
          </span>
          <b className="font-semibold tabular-nums">{formatos[formato](d.v[s.k] ?? 0)}</b>
        </p>
      ))}
    </div>
  );
}

function Tabla({ datos, series, formato, eje }: { datos: Punto[]; series: Serie[]; formato: Formato; eje: string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-[13px] font-semibold text-brand">Ver como tabla</summary>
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

const TAMANO = { width: 640, height: 240 }; // tamaño inicial, antes de medir la pantalla

/** Dinero mes a mes: líneas con relleno difuminado. */
export function AreaMeses({ datos, series, etiqueta, formato = "cop", eje = "Mes" }: { datos: Punto[]; series: Serie[]; etiqueta: string; formato?: Formato; eje?: string }) {
  return (
    <figure aria-label={etiqueta}>
      <Leyenda series={series} />
      <div className="h-60">
        <ResponsiveContainer initialDimension={TAMANO}>
          <AreaChart data={datos} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.k} id={`relleno-${s.k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={s.color} stopOpacity={0.28} />
                  <stop offset="1" stopColor={s.color} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            {cuadricula}
            <XAxis dataKey="x" {...ejes} padding={{ left: 12, right: 12 }} />
            <YAxis {...ejes} width={58} tickFormatter={corto[formato]} />
            <Tooltip cursor={{ stroke: "#94a3b8" }} content={(p) => <Detalle active={p.active} payload={p.payload} series={series} formato={formato} />} />
            {series.map((s) => (
              <Area key={s.k} dataKey={(d: Punto) => d.v[s.k] ?? 0} name={s.nombre} type="monotone" stroke={s.color} strokeWidth={2} fill={`url(#relleno-${s.k})`} dot={{ r: 4, fill: s.color, stroke: "#fff", strokeWidth: 2, fillOpacity: 1 }} activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <Tabla datos={datos} series={series} formato={formato} eje={eje} />
    </figure>
  );
}

/** Columnas apiladas por día o por mes. */
export function Columnas({ datos, series, etiqueta, formato = "numero", eje = "Día" }: { datos: Punto[]; series: Serie[]; etiqueta: string; formato?: Formato; eje?: string }) {
  return (
    <figure aria-label={etiqueta}>
      <Leyenda series={series} />
      <div className="h-60">
        <ResponsiveContainer initialDimension={TAMANO}>
          <BarChart data={datos} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} maxBarSize={28}>
            {cuadricula}
            <XAxis dataKey="titulo" tickFormatter={(_, i) => datos[i]?.x ?? ""} {...ejes} minTickGap={14} />
            <YAxis {...ejes} width={formato === "numero" ? 34 : 58} allowDecimals={formato !== "numero"} tickFormatter={corto[formato]} />
            <Tooltip cursor={{ fill: "#f1f5f9" }} content={(p) => <Detalle active={p.active} payload={p.payload} series={series} formato={formato} />} />
            {series.map((s) => (
              <Bar key={s.k} dataKey={(d: Punto) => d.v[s.k] ?? 0} name={s.nombre} stackId="total" fill={s.color} stroke="#fff" strokeWidth={1.5} radius={3} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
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
            <Pie data={datos.map((d) => ({ ...d, fill: d.color ?? SERIE[d.serie] }))} dataKey="v" nameKey="nombre" innerRadius="68%" outerRadius="98%" paddingAngle={2} cornerRadius={4} stroke="none" startAngle={90} endAngle={-270} />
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
              <span className="mt-1 size-3 shrink-0 rounded-sm" style={{ background: d.color ?? SERIE[d.serie] }} />
              <span className="flex-1">
                <span className="flex justify-between gap-3">
                  {d.nombre} <span className="tabular-nums text-muted">{Math.round((d.v / total) * 100)} %</span>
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
  const tope = max ?? Math.max(...datos.map((d) => d.v), 0.000001);
  return (
    <ul className="space-y-3">
      {datos.map((d) => (
        <li key={d.nombre} title={d.sub ? `${d.nombre}: ${d.texto}, ${d.sub}` : `${d.nombre}: ${d.texto}`}>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="truncate">{d.nombre}</span>
            <b className="shrink-0 font-semibold tabular-nums">{d.texto}</b>
          </div>
          <div className="mt-1 h-2.5">
            <div className="h-full rounded-r" style={{ width: `${Math.max(0.5, (d.v / tope) * 100)}%`, background: SERIE[0] }} />
          </div>
          {d.sub && <p className="mt-0.5 text-[13px] text-muted">{d.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

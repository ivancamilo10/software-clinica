/** Gráficos SVG livianos, sin librerías, con el estilo de la referencia. */

/** Onda suave tipo ECG / tendencia. */
export function Wave({ data: raw, className = "", dot = false }: { data: number[]; className?: string; dot?: boolean }) {
  const w = 120;
  const h = 48;
  const data = raw.length < 2 ? [0, 0] : raw;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 6 - ((v - min) / span) * (h - 12)] as const);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} preserveAspectRatio="none" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {dot && <circle cx={last[0]} cy={last[1]} r={2.6} fill="var(--color-brand)" />}
    </svg>
  );
}

/** Líneas verticales finas; la última resaltada en azul. */
export function Ticks({ data, className = "" }: { data: number[]; className?: string }) {
  const max = Math.max(...data, 1);
  return (
    <div className={`flex h-full items-center justify-around gap-1 ${className}`} aria-hidden>
      {data.map((v, i) => {
        const hi = i === data.length - 1;
        return (
          <span
            key={i}
            className={`w-[2px] rounded-full ${hi ? "bg-brand" : "bg-faint/60"}`}
            style={{ height: `${25 + (v / max) * 60}%` }}
          />
        );
      })}
    </div>
  );
}

/**
 * Gráfico de cápsulas (como "Heart Rate"): para cada columna, una cápsula vertical
 * desde min hasta max. Las columnas resaltadas van en azul.
 */
export function Capsules({
  columns,
  yTicks,
  xLabels,
}: {
  columns: { min: number; max: number; highlight?: boolean; title?: string }[];
  yTicks: number[];
  xLabels: string[];
}) {
  const top = Math.max(...yTicks);
  const bottom = Math.min(...yTicks);
  const range = top - bottom || 1;
  const pct = (v: number) => ((Math.min(Math.max(v, bottom), top) - bottom) / range) * 100;

  return (
    <div className="flex gap-3">
      <div className="flex h-48 flex-col justify-between py-1 text-xs text-faint">
        {[...yTicks].sort((a, b) => b - a).map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative flex h-48 items-stretch justify-between gap-1">
          {columns.map((c, i) => {
            const lo = pct(c.min);
            const hi = pct(Math.max(c.max, c.min));
            return (
              <div key={i} className="relative flex-1" title={c.title}>
                <span
                  className={`absolute left-1/2 w-[5px] -translate-x-1/2 rounded-full ${c.highlight ? "bg-brand" : "bg-faint/70"}`}
                  style={{ bottom: `${lo}%`, height: `max(${hi - lo}%, 8px)` }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex justify-between text-xs text-faint">
          {xLabels.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Anillo de progreso pequeño (como "Oxygen Level"). */
export function Ring({ value, size = 28 }: { value: number; size?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-brand-50)" strokeWidth={3} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-brand)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * c} ${c}`}
      />
    </svg>
  );
}

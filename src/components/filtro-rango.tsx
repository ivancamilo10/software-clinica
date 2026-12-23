import Link from "next/link";
import { hoyISO, lunesDe, sumarDias } from "@/lib/fechas";

/** Rango de fechas con accesos rápidos. Va dentro de una barra de filtros; `children` agrega más campos. */
export function FiltroRango({ base, desde, hasta, extra = {}, children }: { base: string; desde: string; hasta: string; extra?: Record<string, string>; children?: React.ReactNode }) {
  const hoy = hoyISO();
  const rapidos = [
    { l: "Esta semana", d: lunesDe(hoy), h: hoy },
    { l: "Este mes", d: `${hoy.slice(0, 7)}-01`, h: hoy },
    { l: "Últimos 30 días", d: sumarDias(hoy, -29), h: hoy },
    { l: "Últimos 90 días", d: sumarDias(hoy, -89), h: hoy },
  ];
  return (
    <div className="mb-6 space-y-3">
      <form action={base} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="label">Desde</span>
          <input type="date" name="desde" defaultValue={desde} key={desde} className="input h-10 w-40" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">Hasta</span>
          <input type="date" name="hasta" defaultValue={hasta} key={hasta} className="input h-10 w-40" />
        </label>
        {children}
        <button className="btn-primary !min-h-10">Aplicar</button>
      </form>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {rapidos.map((r) => (
          <Link key={r.l} href={`${base}?${new URLSearchParams({ ...extra, desde: r.d, hasta: r.h })}`} aria-current={r.d === desde && r.h === hasta ? "true" : undefined} className="font-medium text-brand hover:underline aria-[current]:font-semibold aria-[current]:text-ink aria-[current]:underline">
            {r.l}
          </Link>
        ))}
      </p>
    </div>
  );
}

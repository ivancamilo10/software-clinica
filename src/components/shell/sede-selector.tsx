"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Building2, ChevronDown } from "lucide-react";
import { cambiarSede } from "@/lib/org-actions";

type Sede = { id: number; nombre: string };

/** Píldora del encabezado: muestra la sede actual y, si hay varias, permite cambiarla. */
export function SedeSelector({ sedes, actual }: { sedes: Sede[]; actual: Sede }) {
  const pathname = usePathname();
  const qs = useSearchParams().toString();

  const base = "flex h-10 items-center gap-2 rounded-xl bg-card pl-2 pr-3 text-sm font-semibold tracking-[-0.01em] shadow-[var(--shadow-soft)] transition hover:shadow-[var(--shadow-hover)]";
  const icono = (
    <span className="grid size-7 place-items-center rounded-md bg-brand-50 text-brand shadow-[inset_0_0_0_1px_rgb(11_99_246/0.15)]">
      <Building2 size={14} strokeWidth={1.8} />
    </span>
  );

  if (sedes.length < 2) {
    return (
      <span className={base} title="Sede actual">
        {icono}
        <span className="hidden max-w-40 truncate md:inline">{actual.nombre}</span>
      </span>
    );
  }

  return (
    <form action={cambiarSede} className={`${base} relative`}>
      <input type="hidden" name="volver" value={qs ? `${pathname}?${qs}` : pathname} />
      {icono}
      <label className="sr-only" htmlFor="sede-actual">
        Sede actual
      </label>
      <select
        id="sede-actual"
        name="sedeId"
        defaultValue={actual.id}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="max-w-40 cursor-pointer appearance-none bg-transparent pr-5 outline-none"
      >
        {sedes.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 text-muted" />
    </form>
  );
}

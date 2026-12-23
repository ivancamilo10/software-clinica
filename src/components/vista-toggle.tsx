import Link from "next/link";

/** Vistas de la agenda: día, semana y mes. Conserva los filtros elegidos (`qs`). */
export function VistaToggle({ actual, fecha, qs = "" }: { actual: "dia" | "semana" | "mes"; fecha: string; qs?: string }) {
  const vistas = [
    { v: "dia", l: "Día", href: `/agenda?fecha=${fecha}${qs}` },
    { v: "semana", l: "Semana", href: `/agenda/semana?semana=${fecha}${qs}` },
    { v: "mes", l: "Mes", href: `/agenda/mes?mes=${fecha.slice(0, 7)}${qs}` },
  ];
  return (
    <nav aria-label="Vista de la agenda" className="flex items-center rounded-lg bg-well p-1">
      {vistas.map((x) => (
        <Link key={x.v} href={x.href} aria-current={x.v === actual ? "page" : undefined} className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${x.v === actual ? "bg-card text-brand shadow-[var(--shadow-soft)]" : "text-muted hover:text-ink"}`}>
          {x.l}
        </Link>
      ))}
    </nav>
  );
}

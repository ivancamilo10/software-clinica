import Link from "next/link";

/** Interruptor Día / Semana de la agenda. */
export function VistaToggle({ actual, dia, semana, profesional }: { actual: "dia" | "semana"; dia: string; semana: string; profesional?: number }) {
  const p = profesional ? `&profesional=${profesional}` : "";
  const cls = (on: boolean) => `rounded-full px-4 py-1.5 text-xs font-semibold transition ${on ? "bg-brand text-white shadow-[var(--shadow-brand)]" : "text-muted hover:text-ink"}`;
  return (
    <div className="flex items-center rounded-full bg-card p-1 border border-white shadow-[var(--shadow-soft)]">
      <Link href={`/agenda?fecha=${dia}${p}`} className={cls(actual === "dia")}>
        Día
      </Link>
      <Link href={`/agenda/semana?semana=${semana}${p}`} className={cls(actual === "semana")}>
        Semana
      </Link>
    </div>
  );
}

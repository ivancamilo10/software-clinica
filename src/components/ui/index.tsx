import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { EstadoTurno } from "@/db/schema";
import { Spotlight } from "./efectos";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm font-medium text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Tarjeta de métrica: ícono + etiqueta + valor arriba, pozo con gráfico y chip de valor abajo. */
export function StatCard({
  icon: Icon,
  label,
  value,
  tone = "neutral",
  chart,
  chip,
  chipSub,
  chipTone = "white",
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  tone?: "neutral" | "brand";
  chart?: React.ReactNode;
  chip?: React.ReactNode;
  chipSub?: string;
  chipTone?: "white" | "brand";
  href?: string;
}) {
  const body = (
    <Spotlight className={`card flex h-full flex-col gap-3 p-2 ${href ? "card-hover" : ""}`}>
      <div className="flex items-center gap-3 p-1">
        <span className="icon-tile" data-tone={tone}>
          <Icon size={18} strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <p className="label truncate">{label}</p>
          <p className="text-[15px] font-bold tracking-[-0.02em]">{value}</p>
        </div>
      </div>
      {(chart || chip) && (
        <div className="well flex h-20 items-stretch overflow-hidden">
          <div className="min-w-0 flex-1 px-3 py-2 text-brand">{chart}</div>
          {chip !== undefined && (
            <div
              className={`m-1 flex w-14 flex-col items-center justify-center rounded-lg text-center ${
                chipTone === "brand" ? "bg-brand text-white shadow-[var(--shadow-brand)]" : "bg-white text-ink"
              }`}
            >
              <span className="text-sm font-bold leading-none">{chip}</span>
              {chipSub && <span className={`mt-1 text-[10px] ${chipTone === "brand" ? "text-white/80" : "text-muted"}`}>{chipSub}</span>}
            </div>
          )}
        </div>
      )}
    </Spotlight>
  );
  return href ? (
    <Link href={href} className="block rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name
    .replace(/^(Dra?\.)\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  // tono estable según el nombre
  const hues = ["from-amber-200 to-yellow-300", "from-rose-200 to-orange-300", "from-stone-200 to-stone-300", "from-yellow-200 to-amber-300", "from-orange-100 to-amber-200"];
  const hue = hues[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % hues.length];
  const dim = size === "sm" ? "size-8 text-[11px]" : size === "lg" ? "size-16 text-lg" : "size-10 text-xs";
  return (
    <span className={`grid shrink-0 place-items-center rounded-[10px] bg-gradient-to-br ${hue} font-bold text-ink/70 shadow-[inset_0_0_0_1px_rgb(16_24_40/0.06)] ${dim}`} aria-hidden>
      {initials}
    </span>
  );
}

const ESTADOS: Record<EstadoTurno, { label: string; cls: string }> = {
  pendiente: { label: "Pendiente", cls: "bg-amber-50 text-amber-700" },
  confirmado: { label: "Confirmado", cls: "bg-brand-50 text-brand" },
  en_sala: { label: "En sala", cls: "bg-violet-50 text-violet-700" },
  atendido: { label: "Atendido", cls: "bg-emerald-50 text-emerald-700" },
  ausente: { label: "Ausente", cls: "bg-rose-50 text-danger" },
  cancelado: { label: "Cancelado", cls: "bg-slate-100 text-muted" },
};
export const estadoLabel = (e: EstadoTurno) => ESTADOS[e].label;

export function EstadoBadge({ estado }: { estado: EstadoTurno }) {
  const e = ESTADOS[estado];
  return (
    <span className={`pill ${e.cls}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {e.label}
    </span>
  );
}

export function LinkButton({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "ghost" }) {
  return (
    <Link href={href} className={variant === "primary" ? "btn-primary" : "btn-ghost"}>
      {children}
      {variant === "primary" && <ArrowRight size={16} strokeWidth={1.8} />}
    </Link>
  );
}

export function CornerLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="grid size-7 place-items-center rounded-lg bg-brand text-white shadow-[var(--shadow-brand)] transition hover:bg-brand-600 active:scale-95"
    >
      <ArrowUpRight size={14} strokeWidth={2} />
    </Link>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-[#d5dae1] bg-white/50 px-4 py-10 text-center text-sm font-medium text-muted">{children}</p>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="text-[11px] font-medium text-faint">{hint}</span>}
    </label>
  );
}

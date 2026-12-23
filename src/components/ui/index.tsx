import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { EstadoTurno } from "@/db/schema";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[70ch] text-[15px] text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Cifra con su nombre y, si hace falta, qué significa o cómo cambió. */
export function Cifra({ k, v, sub, href, tono }: { k: string; v: React.ReactNode; sub?: React.ReactNode; href?: string; tono?: "alerta" | "bien" }) {
  const cuerpo = (
    <div className={`card h-full px-4 py-3.5 ${href ? "card-hover" : ""}`}>
      <p className="label">{k}</p>
      <p className={`mt-0.5 text-[26px] font-semibold leading-tight tabular-nums ${tono === "alerta" ? "text-danger" : tono === "bien" ? "text-success" : ""}`}>{v}</p>
      {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
    </div>
  );
  return href ? <Link href={href}>{cuerpo}</Link> : cuerpo;
}

const AVISO = { info: "bg-brand-50 text-brand-700", aviso: "bg-amber-50 text-amber-900", bien: "bg-emerald-50 text-emerald-800", error: "bg-rose-50 text-danger" } as const;

/** Mensaje dentro de la página: qué pasa y qué se puede hacer. */
export function Aviso({ tono = "info", children, className = "" }: { tono?: keyof typeof AVISO; children: React.ReactNode; className?: string }) {
  return (
    <div role={tono === "error" ? "alert" : "status"} className={`rounded-lg px-4 py-3 text-sm ${AVISO[tono]} ${className}`}>
      {children}
    </div>
  );
}

/** Filtros como fichas: la elegida se ve rellena. */
export function Fichas({ opciones, actual, etiqueta }: { opciones: { v: string; l: React.ReactNode; href: string }[]; actual: string; etiqueta: string }) {
  return (
    <nav aria-label={etiqueta} className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <Link key={o.v} href={o.href} aria-current={o.v === actual ? "true" : undefined} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${o.v === actual ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)] hover:text-brand"}`}>
          {o.l}
        </Link>
      ))}
    </nav>
  );
}

export function Paginas({ pagina, total, porPagina, href }: { pagina: number; total: number; porPagina: number; href: (n: number) => string }) {
  const n = Math.max(1, Math.ceil(total / porPagina));
  if (n === 1) return null;
  return (
    <nav aria-label="Páginas" className="mt-4 flex items-center justify-between text-sm text-muted">
      {pagina > 1 ? <Link href={href(pagina - 1)} className="btn-accion">Anterior</Link> : <span />}
      <span>
        Página {pagina} de {n}
      </span>
      {pagina < n ? <Link href={href(pagina + 1)} className="btn-accion">Siguiente</Link> : <span />}
    </nav>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name
    .replace(/^(Dra?\.|Ft\.)\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  const dim = size === "sm" ? "size-8 text-[11px]" : size === "lg" ? "size-16 text-lg" : "size-10 text-xs";
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand ${dim}`} aria-hidden>
      {initials}
    </span>
  );
}

/** El dorado queda reservado para lo que está pasando ahora. */
export const ESTADOS: Record<EstadoTurno, { label: string; cls: string; color: string }> = {
  pendiente: { label: "Pendiente", cls: "bg-well text-ink", color: "#b9afc2" },
  confirmado: { label: "Confirmado", cls: "bg-brand-50 text-brand", color: "#b97a98" },
  en_sala: { label: "En sala", cls: "bg-violet-50 text-violet-800", color: "#6a2546" },
  en_atencion: { label: "En atención", cls: "bg-oro-50 text-oro", color: "#d99a1c" },
  atendido: { label: "Atendido", cls: "bg-emerald-50 text-emerald-800", color: "#3f8f70" },
  ausente: { label: "No asistió", cls: "bg-rose-50 text-danger", color: "#d0605a" },
  cancelado: { label: "Cancelado", cls: "bg-well text-muted", color: "#d9d3de" },
  reprogramado: { label: "Reprogramado", cls: "bg-well text-muted", color: "#d9d3de" },
};
export const estadoLabel = (e: EstadoTurno) => ESTADOS[e].label;

export function EstadoBadge({ estado }: { estado: EstadoTurno }) {
  const e = ESTADOS[estado];
  return (
    <span className={`pill ${e.cls}`}>
      <span className="size-2 rounded-full" style={{ background: e.color }} />
      {e.label}
    </span>
  );
}

export function LinkButton({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "ghost" }) {
  return (
    <Link href={href} className={variant === "primary" ? "btn-primary" : "btn-ghost"}>
      {children}
    </Link>
  );
}

export function CornerLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="grid size-7 place-items-center rounded-lg bg-brand text-white  transition hover:bg-brand-600 active:scale-95"
    >
      <ArrowUpRight size={14} strokeWidth={2} />
    </Link>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-well/60 px-4 py-8 text-center text-sm text-muted">{children}</p>;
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

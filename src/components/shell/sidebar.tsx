"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, CalendarDays, CalendarClock, Users, FileHeart, Stethoscope, Wallet, Receipt, UserCog, ShieldCheck, FileText, HandCoins, BellRing, Layers, Building2, FileSignature, MessageCircle } from "lucide-react";
import { puede, type Rol } from "@/lib/permisos";

/** Menú agrupado por área de trabajo, con el nombre siempre visible junto al icono. */
const grupos = [
  {
    titulo: "Atención",
    items: [
      { href: "/", label: "Panel", icon: LayoutGrid, permiso: "panel" },
      { href: "/agenda", label: "Agenda", icon: CalendarDays, permiso: "agenda" },
      { href: "/chat", label: "Chat de WhatsApp", icon: MessageCircle, permiso: "chat" },
      { href: "/disponibilidad", label: "Disponibilidad", icon: CalendarClock, permiso: "disponibilidad" },
      { href: "/recordatorios", label: "Recordatorios y portal", icon: BellRing, permiso: "recordatorios" },
    ],
  },
  {
    titulo: "Pacientes",
    items: [
      { href: "/pacientes", label: "Pacientes", icon: Users, permiso: "pacientes" },
      { href: "/historias", label: "Historias clínicas", icon: FileHeart, permiso: "historia" },
      { href: "/packs", label: "Paquetes de sesiones", icon: Layers, permiso: "packs" },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { href: "/caja", label: "Caja", icon: Wallet, permiso: "caja" },
      { href: "/convenios", label: "Convenios y tarifas", icon: Receipt, permiso: "convenios" },
      { href: "/facturacion", label: "Facturación a EPS", icon: FileText, permiso: "facturacion" },
      { href: "/honorarios", label: "Honorarios", icon: HandCoins, permiso: "honorarios" },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { href: "/profesionales", label: "Profesionales", icon: Stethoscope, permiso: "profesionales" },
      { href: "/usuarios", label: "Usuarios", icon: UserCog, permiso: "usuarios" },
      { href: "/organizacion", label: "Organización y sedes", icon: Building2, permiso: "organizacion" },
      { href: "/consentimientos", label: "Consentimientos", icon: FileSignature, permiso: "plantillas" },
      { href: "/auditoria", label: "Auditoría", icon: ShieldCheck, permiso: "auditoria" },
    ],
  },
] as const;

export function Sidebar({ rol, variant }: { rol: Rol; variant: "rail" | "bar" }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const visibles = grupos.map((g) => ({ ...g, items: g.items.filter((i) => puede(rol, i.permiso)) })).filter((g) => g.items.length);

  if (variant === "bar") {
    // Móvil: barra inferior deslizable, con el nombre corto bajo cada icono.
    return (
      <nav aria-label="Principal" className="fixed inset-x-3 bottom-3 z-40 flex gap-1 overflow-x-auto rounded-xl bg-card/95 p-1.5 shadow-[var(--shadow-float)] backdrop-blur sm:hidden">
        {visibles.flatMap((g) => g.items).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            data-active={isActive(href)}
            aria-current={isActive(href) ? "page" : undefined}
            className="flex w-[72px] shrink-0 flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-semibold text-muted transition active:scale-95 data-[active=true]:bg-brand data-[active=true]:text-white data-[active=true]:shadow-[var(--shadow-brand)]"
          >
            <Icon size={18} strokeWidth={1.6} />
            <span className="w-full truncate text-center">{label.split(" ")[0]}</span>
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Principal" className="space-y-5">
      {visibles.map((g) => (
        <div key={g.titulo}>
          <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.08em] text-faint">{g.titulo}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  data-active={isActive(href)}
                  aria-current={isActive(href) ? "page" : undefined}
                  className="group relative flex items-center gap-3 rounded-lg py-1.5 pl-1.5 pr-3 text-[13px] font-semibold tracking-[-0.01em] text-ink/70 transition duration-200 hover:bg-white hover:text-ink hover:shadow-[var(--shadow-soft)] active:scale-[0.98] data-[active=true]:bg-brand data-[active=true]:text-white data-[active=true]:shadow-[var(--shadow-brand)]"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-md bg-card text-ink/80 shadow-[var(--shadow-soft)] transition group-hover:text-brand group-data-[active=true]:bg-white/15 group-data-[active=true]:text-white group-data-[active=true]:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]">
                    <Icon size={16} strokeWidth={1.6} />
                  </span>
                  <span className="truncate">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

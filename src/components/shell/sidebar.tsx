"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SquaresFour, CalendarCheck, ChatsCircle, HourglassMedium, BellRinging, UserFocus, ClipboardText, Diamond, Wallet, Handshake, Receipt, Coins, Stethoscope, Key, Buildings, PenNib, Scroll, Camera } from "@phosphor-icons/react";
import { puede, type Rol } from "@/lib/permisos";

/** Menú agrupado por área de trabajo, con el nombre siempre visible junto al icono. */
const grupos = [
  {
    titulo: "Atención",
    items: [
      { href: "/", label: "Panel", icon: SquaresFour, permiso: "panel" },
      { href: "/agenda", label: "Agenda", icon: CalendarCheck, permiso: "agenda" },
      { href: "/chat", label: "Chat de WhatsApp", icon: ChatsCircle, permiso: "chat" },
      { href: "/disponibilidad", label: "Disponibilidad", icon: HourglassMedium, permiso: "disponibilidad" },
      { href: "/recordatorios", label: "Recordatorios", icon: BellRinging, permiso: "recordatorios" },
    ],
  },
  {
    titulo: "Pacientes",
    items: [
      { href: "/pacientes", label: "Pacientes", icon: UserFocus, permiso: "pacientes" },
      { href: "/fotos", label: "Fotos", icon: Camera, permiso: "fotos" },
      { href: "/historias", label: "Historias clínicas", icon: ClipboardText, permiso: "historia" },
      { href: "/packs", label: "Paquetes", icon: Diamond, permiso: "packs" },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { href: "/caja", label: "Caja", icon: Wallet, permiso: "caja" },
      { href: "/convenios", label: "Convenios y tarifas", icon: Handshake, permiso: "convenios" },
      { href: "/facturacion", label: "Facturación EPS", icon: Receipt, permiso: "facturacion" },
      { href: "/honorarios", label: "Honorarios", icon: Coins, permiso: "honorarios" },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { href: "/profesionales", label: "Profesionales", icon: Stethoscope, permiso: "profesionales" },
      { href: "/usuarios", label: "Usuarios", icon: Key, permiso: "usuarios" },
      { href: "/organizacion", label: "Organización", icon: Buildings, permiso: "organizacion" },
      { href: "/consentimientos", label: "Consentimientos", icon: PenNib, permiso: "plantillas" },
      { href: "/auditoria", label: "Auditoría", icon: Scroll, permiso: "auditoria" },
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
            <Icon size={22} weight="duotone" />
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
          <ul className="space-y-1">
            {g.items.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  data-active={isActive(href)}
                  aria-current={isActive(href) ? "page" : undefined}
                  className="group relative flex items-center gap-3 rounded-lg py-2 pl-2 pr-3 text-[14.5px] font-semibold tracking-[-0.01em] text-ink/70 transition duration-200 hover:bg-white hover:text-ink hover:shadow-[var(--shadow-soft)] active:scale-[0.98] data-[active=true]:bg-brand data-[active=true]:text-white data-[active=true]:shadow-[var(--shadow-brand)]"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand transition group-hover:bg-white group-data-[active=true]:bg-white/15 group-data-[active=true]:text-white group-data-[active=true]:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]">
                    <Icon size={22} weight="duotone" />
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

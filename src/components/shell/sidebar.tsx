"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { SquaresFour, CalendarCheck, ChatsCircle, HourglassMedium, BellRinging, UserFocus, ClipboardText, Diamond, Wallet, Handshake, Receipt, Coins, Stethoscope, Key, Buildings, PenNib, Scroll, Camera, FileText, Package, Smiley, ListChecks, CaretDown, ShoppingBag } from "@phosphor-icons/react";
import { puede, type Rol } from "@/lib/permisos";

/** Menú agrupado por área de trabajo, con el nombre siempre visible junto al icono. */
const grupos = [
  {
    titulo: "Atención",
    items: [
      { href: "/", label: "Panel", icon: SquaresFour, permiso: "panel" },
      { href: "/tareas", label: "Tareas", icon: ListChecks, permiso: "tareas" },
      { href: "/agenda", label: "Agenda", icon: CalendarCheck, permiso: "agenda" },
      { href: "/chat", label: "Chat de WhatsApp", icon: ChatsCircle, permiso: "chat" },
    ],
  },
  {
    titulo: "Pacientes",
    items: [
      { href: "/pacientes", label: "Pacientes", icon: UserFocus, permiso: "pacientes" },
      { href: "/fotos", label: "Fotos", icon: Camera, permiso: "fotos" },
      { href: "/historias", label: "Historias clínicas", icon: ClipboardText, permiso: "historia" },
      { href: "/presupuestos", label: "Presupuestos", icon: FileText, permiso: "presupuestos" },
      { href: "/packs", label: "Paquetes", icon: Diamond, permiso: "packs" },
    ],
  },
  {
    // La venta de productos es un negocio aparte de los servicios médicos.
    titulo: "Productos",
    items: [
      { href: "/ventas", label: "Vender productos", icon: ShoppingBag, permiso: "inventario" },
      { href: "/inventario", label: "Inventario", icon: Package, permiso: "inventario" },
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
    titulo: "Configuración",
    items: [
      { href: "/disponibilidad", label: "Disponibilidad", icon: HourglassMedium, permiso: "disponibilidad" },
      { href: "/recordatorios", label: "Recordatorios", icon: BellRinging, permiso: "recordatorios" },
      { href: "/profesionales", label: "Profesionales", icon: Stethoscope, permiso: "profesionales" },
      { href: "/usuarios", label: "Usuarios", icon: Key, permiso: "usuarios" },
      { href: "/organizacion", label: "Organización", icon: Buildings, permiso: "organizacion" },
      { href: "/consentimientos", label: "Consentimientos", icon: PenNib, permiso: "plantillas" },
      { href: "/encuestas", label: "Satisfacción", icon: Smiley, permiso: "encuestas" },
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

  return <NavLateral grupos={visibles} isActive={isActive} />;
}

type GrupoVisible = { titulo: string; items: readonly { href: string; label: string; icon: React.ElementType }[] };

/** Grupos plegables: quedan abiertos el del lugar donde estás y los de uso diario; el resto se abre con un clic. */
function NavLateral({ grupos, isActive }: { grupos: GrupoVisible[]; isActive: (href: string) => boolean }) {
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const abierto = (g: GrupoVisible) => abiertos[g.titulo] ?? (g.items.some((i) => isActive(i.href)) || g.titulo === "Atención" || g.titulo === "Pacientes" || g.titulo === "Productos");
  return (
    <nav aria-label="Principal" className="space-y-1">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <button
            type="button"
            aria-expanded={abierto(g)}
            onClick={() => setAbiertos((a) => ({ ...a, [g.titulo]: !abierto(g) }))}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-bold text-faint transition hover:text-ink"
          >
            {g.titulo}
            <CaretDown size={13} weight="bold" className={`transition ${abierto(g) ? "" : "-rotate-90"}`} />
          </button>
          {abierto(g) && (
            <ul className="mb-2 space-y-0.5">
              {g.items.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    data-active={isActive(href)}
                    aria-current={isActive(href) ? "page" : undefined}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-semibold text-ink/75 transition hover:bg-white hover:text-ink data-[active=true]:bg-brand data-[active=true]:text-white data-[active=true]:shadow-[var(--shadow-brand)]"
                  >
                    <Icon size={20} weight="duotone" className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}
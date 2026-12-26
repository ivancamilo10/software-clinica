"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, UserPlus, CreditCard, SquaresFour, LifeBuoy, Mail, CalendarCheck, CalendarPlus, ChatsCircle, HourglassMedium, BellRinging, UserFocus, ClipboardText, Diamond, Wallet, Handshake, Receipt, Coins, Stethoscope, Key, Buildings, PenNib, Scroll, Camera, FileText, Package, Smiley, ListChecks, CaretDown, ShoppingBag, Bank, ChartBar, Star, Door, BookOpen, ScanFace, Play } from "@/components/iconos";
import { puede, type Rol } from "@/lib/permisos";

/** Menú en el orden en que avanza el trabajo: el día, la persona, el dinero, la mejora y los ajustes. */
const grupos = [
  {
    titulo: "Hoy",
    items: [
      { href: "/", label: "Mi día", icon: SquaresFour, permiso: "panel" },
      { href: "/agenda", label: "Agenda", icon: CalendarCheck, permiso: "agenda" },
      { href: "/chat", label: "Chat de WhatsApp", icon: ChatsCircle, permiso: "chat" },
      { href: "/tareas", label: "Tareas", icon: ListChecks, permiso: "tareas" },
      { href: "/guia", label: "Guía", icon: BookOpen, permiso: "guia" },
    ],
  },
  {
    titulo: "Pacientes",
    items: [
      { href: "/pacientes", label: "Pacientes", icon: UserFocus, permiso: "pacientes" },
      { href: "/historias", label: "Historias clínicas", icon: ClipboardText, permiso: "historia" },
      { href: "/fotos", label: "Fotos", icon: Camera, permiso: "fotos" },
      { href: "/vitrina", label: "Vitrina de resultados", icon: Sparkles, permiso: "fotos" },
      { href: "/mapa-facial", label: "Mapa facial", icon: ScanFace, permiso: "consultar" },
      { href: "/presupuestos", label: "Presupuestos", icon: FileText, permiso: "presupuestos" },
      { href: "/packs", label: "Paquetes", icon: Diamond, permiso: "packs" },
      { href: "/seguimiento", label: "Seguimiento", icon: Stethoscope, permiso: "tareas" },
      { href: "/huecos", label: "Huecos por llenar", icon: CalendarPlus, permiso: "agendar" },
      { href: "/recuperar", label: "Por recuperar", icon: UserPlus, permiso: "tareas" },
    ],
  },
  {
    // La venta de productos es un negocio aparte de los servicios médicos.
    titulo: "Productos",
    items: [
      { href: "/ventas", label: "Vender productos", icon: ShoppingBag, permiso: "inventario" },
      { href: "/inventario", label: "Productos", icon: Package, permiso: "inventario" },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { href: "/caja", label: "Caja", icon: Wallet, permiso: "caja" },
      { href: "/deudas", label: "Pacientes que deben", icon: CreditCard, permiso: "caja" },
      { href: "/factura-electronica", label: "Factura electrónica", icon: Receipt, permiso: "facturaElectronica" },
      { href: "/facturacion", label: "Facturación EPS", icon: Bank, permiso: "facturacion" },
      { href: "/convenios", label: "Convenios y tarifas", icon: Handshake, permiso: "convenios" },
      { href: "/honorarios", label: "Honorarios", icon: Coins, permiso: "honorarios" },
    ],
  },
  {
    titulo: "Cómo vamos",
    items: [
      { href: "/indicadores", label: "Indicadores", icon: ChartBar, permiso: "indicadores" },
      { href: "/informe-mensual", label: "Informe mensual", icon: Mail, permiso: "verIngresos" },
      { href: "/resultados", label: "Resultados del mes", icon: Camera, permiso: "resultados" },
      { href: "/supervision", label: "Calidad de atención", icon: Star, permiso: "supervision" },
      { href: "/encuestas", label: "Satisfacción", icon: Smiley, permiso: "encuestas" },
      { href: "/auditoria", label: "Auditoría", icon: Scroll, permiso: "auditoria" },
    ],
  },
  {
    titulo: "Configuración",
    items: [
      { href: "/salas", label: "Salas y servicios", icon: Door, permiso: "salas" },
      { href: "/pantalla", label: "Pantalla de la sala", icon: Play, permiso: "salas" },
      { href: "/disponibilidad", label: "Horarios", icon: HourglassMedium, permiso: "disponibilidad" },
      { href: "/recordatorios", label: "Recordatorios", icon: BellRinging, permiso: "recordatorios" },
      { href: "/consentimientos", label: "Consentimientos", icon: PenNib, permiso: "plantillas" },
      { href: "/profesionales", label: "Profesionales", icon: Stethoscope, permiso: "profesionales" },
      { href: "/usuarios", label: "Usuarios", icon: Key, permiso: "usuarios" },
      { href: "/organizacion", label: "Organización", icon: Buildings, permiso: "organizacion" },
    ],
  },
  {
    titulo: "Ayuda",
    items: [{ href: "/ayuda", label: "Ayuda y soporte", icon: LifeBuoy, permiso: "guia" }],
  },
] as const;

export function Sidebar({ rol, variant, ocultos = [], esperan = 0 }: { rol: Rol; variant: "rail" | "bar"; ocultos?: string[]; esperan?: number }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  const visibles = grupos.map((g) => ({ ...g, items: g.items.filter((i) => puede(rol, i.permiso) && !ocultos.includes(i.permiso)) })).filter((g) => g.items.length);

  if (variant === "bar") {
    // En el celular se toman las fotos: van al lado de la agenda, sin tener que deslizar la barra.
    const items: GrupoVisible["items"][number][] = visibles.flatMap((g) => g.items);
    const fotos = items.findIndex((i) => i.href === "/fotos");
    if (fotos > 2) items.splice(2, 0, ...items.splice(fotos, 1));
    // Móvil: barra inferior deslizable, con el nombre corto bajo cada icono.
    return (
      <nav aria-label="Principal" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex gap-1 overflow-x-auto rounded-xl bg-card/95 p-1.5 shadow-[var(--shadow-float)] backdrop-blur sm:hidden">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            data-active={isActive(href)}
            aria-current={isActive(href) ? "page" : undefined}
            className="flex w-[68px] shrink-0 flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-semibold text-muted transition active:scale-95 data-[active=true]:bg-brand data-[active=true]:text-white"
          >
            <Icon size={22} />
            <span className="w-full truncate text-center">{label.length <= 11 ? label : label.split(" ")[0]}</span>
          </Link>
        ))}
      </nav>
    );
  }

  return <NavLateral grupos={visibles} isActive={isActive} esperan={esperan} />;
}

type GrupoVisible = { titulo: string; items: readonly { href: string; label: string; icon: React.ElementType }[] };

/** Grupos plegables: quedan abiertos el del lugar donde estás y los de uso diario; el resto se abre con un clic. */
function NavLateral({ grupos, isActive, esperan }: { grupos: GrupoVisible[]; isActive: (href: string) => boolean; esperan: number }) {
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const abierto = (g: GrupoVisible) => abiertos[g.titulo] ?? (g.items.some((i) => isActive(i.href)) || g.titulo === "Hoy" || g.titulo === "Pacientes" || g.titulo === "Ayuda" || grupos.length <= 4);
  return (
    <nav aria-label="Principal" className="space-y-1">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <button
            type="button"
            aria-expanded={abierto(g)}
            onClick={() => setAbiertos((a) => ({ ...a, [g.titulo]: !abierto(g) }))}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:text-ink"
          >
            {g.titulo}
            <CaretDown size={13} className={`transition ${abierto(g) ? "" : "-rotate-90"}`} />
          </button>
          {abierto(g) && (
            <ul className="mb-2 space-y-0.5">
              {g.items.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    data-active={isActive(href)}
                    aria-current={isActive(href) ? "page" : undefined}
                    className="relative flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-ink transition-colors before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full hover:bg-well data-[active=true]:bg-brand-50 data-[active=true]:font-semibold data-[active=true]:text-brand data-[active=true]:before:bg-acento"
                  >
                    <Icon size={20} className="shrink-0" />
                    <span className="truncate">{label}</span>
                    {href === "/chat" && esperan > 0 && (
                      <span className="ml-auto rounded-full bg-danger px-2 text-xs font-semibold leading-5 text-white" title="Esperan a una persona">
                        {esperan}
                      </span>
                    )}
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
"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { CaretDown } from "@/components/iconos";
import { grupos } from "./menu";
import { puede, type Rol } from "@/lib/permisos";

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
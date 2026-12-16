import Link from "next/link";
import { Suspense } from "react";
import { Bell, Search } from "lucide-react";
import { Sidebar } from "@/components/shell/sidebar";
import { UserMenu } from "@/components/shell/user-menu";
import { getUsuarioActual } from "@/lib/auth";
import { getSedeActual, getSedesPermitidas } from "@/lib/sede";
import { SedeSelector } from "@/components/shell/sede-selector";

/** Navegación y menú de usuario dependen de la sesión: se resuelven en el servidor por request. */
async function NavSesion({ variant }: { variant: "rail" | "bar" }) {
  const u = await getUsuarioActual();
  return <Sidebar rol={u.rol} variant={variant} />;
}

async function UsuarioSesion() {
  const u = await getUsuarioActual();
  return <UserMenu nombre={u.nombre} rol={u.rol} />;
}

async function SedeSesion() {
  const [sedes, actual] = await Promise.all([getSedesPermitidas(), getSedeActual()]);
  if (!actual) return null;
  return <SedeSelector sedes={sedes} actual={actual} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen bg-frame">
      {/* Riel lateral a toda la altura */}
      {/* Menú lateral a toda la altura: nombre junto a cada icono y desplazamiento propio si no cabe */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-white/40 shadow-[1px_0_0_rgb(16_24_40/0.06)] sm:flex">
        <Link href="/" className="flex shrink-0 items-center gap-3 px-5 pb-4 pt-6" aria-label="Clínica+ inicio">
          <span className="flex size-10 items-center justify-center rounded-xl bg-card text-lg font-extrabold tracking-tight shadow-[var(--shadow-soft)]">
            C<span className="-mt-2.5 text-xs text-brand">+</span>
          </span>
          <span className="text-[17px] font-bold tracking-[-0.03em]">
            Clínica<span className="text-brand">+</span>
          </span>
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 [scrollbar-width:thin]">
          <Suspense fallback={null}>
            <NavSesion variant="rail" />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-4 bg-frame/80 px-4 py-4 backdrop-blur-xl backdrop-saturate-150 sm:px-8 lg:px-10">
          <Link href="/" className="flex size-10 items-center justify-center rounded-xl bg-card text-lg font-extrabold shadow-[var(--shadow-soft)] sm:hidden" aria-label="Inicio">
            C<span className="-mt-2 text-xs text-brand">+</span>
          </Link>
          <form action="/pacientes" className="w-full max-w-md" role="search">
            <label className="flex h-10 items-center gap-2 rounded-xl bg-card pl-3.5 pr-1 shadow-[var(--shadow-soft)] transition focus-within:shadow-[var(--shadow-focus),var(--shadow-soft)]">
              <Search size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden />
              <span className="sr-only">Buscar paciente</span>
              <input name="q" placeholder="Buscar paciente por nombre o cédula…" className="w-full bg-transparent text-sm font-medium outline-none placeholder:font-normal placeholder:text-faint" />
              <button className="h-8 shrink-0 rounded-lg bg-well px-3 text-xs font-semibold text-ink/70 shadow-[var(--ring-line)] transition hover:text-brand" aria-label="Buscar">
                Buscar
              </button>
            </label>
          </form>
          <div className="ml-auto flex items-center gap-3">
            <Suspense fallback={null}>
              <SedeSesion />
            </Suspense>
            <Link href="/agenda" className="btn-circle relative" aria-label="Turnos de hoy">
              <Bell size={17} strokeWidth={1.6} />
              <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-danger ring-2 ring-white" />
            </Link>
            <Suspense fallback={<span className="size-10 rounded-full bg-well" />}>
              <UsuarioSesion />
            </Suspense>
          </div>
        </header>

        <main className="pagina min-w-0 flex-1 px-4 pb-28 pt-2 sm:px-8 sm:pb-10 lg:px-10">{children}</main>
      </div>

      {/* Barra inferior en móvil */}
      <Suspense fallback={null}>
        <NavSesion variant="bar" />
      </Suspense>
    </div>
  );
}

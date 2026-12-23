import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Reserva tu cita", template: "%s · Reserva tu cita" },
  robots: { index: false }, // el portal se comparte por enlace; los códigos de cita no deben indexarse
};

/** Portal público para pacientes: sin menú interno ni sesión. */
export default function PortalLayout({ children }: LayoutProps<"/reservar">) {
  return (
    <div className="min-h-dvh bg-frame">
      <header className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-6">
        <Link href="/reservar" aria-label="Inicio del portal">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo estático */}
          <img src="/logo.png" alt="Dra. Angélica Gnecco" className="h-16 w-auto" />
        </Link>
        <div>
          <p className="text-lg font-semibold leading-tight">Reserva tu cita</p>
          <p className="text-xs text-muted">Elige el día y la hora; tus datos quedan protegidos.</p>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-16">{children}</main>
    </div>
  );
}

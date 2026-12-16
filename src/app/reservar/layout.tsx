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
        <Link href="/reservar" className="grid size-11 place-items-center rounded-full bg-white text-lg font-extrabold text-brand shadow-[var(--shadow-soft)]">
          C<sup className="text-xs">+</sup>
        </Link>
        <div>
          <p className="text-lg font-semibold leading-tight">Reserva tu cita</p>
          <p className="text-xs text-muted">Sin llamadas ni filas · tus datos protegidos</p>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-16">{children}</main>
    </div>
  );
}

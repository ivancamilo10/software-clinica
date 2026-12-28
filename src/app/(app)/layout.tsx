import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { EsqueletoMenu } from "@/components/esqueletos";
import { Sidebar } from "@/components/shell/sidebar";
import { PANTALLAS } from "@/components/shell/menu";
import { UserMenu } from "@/components/shell/user-menu";
import { getUsuarioActual } from "@/lib/auth";
import { getSedeActual, getSedesPermitidas } from "@/lib/sede";
import { SedeSelector } from "@/components/shell/sede-selector";
import { BusquedaRapida } from "@/components/shell/busqueda-rapida";
import { Ayudante } from "@/components/shell/ayudante";
import { SaludoDelDia } from "@/components/shell/saludo-del-dia";
import { vozNatural } from "@/lib/voz";
import { GuiaPantalla } from "@/components/shell/guia-pantalla";
import { MODULO_DE, nombreRol, puede } from "@/lib/permisos";
import { moduloActivo } from "@/lib/plan";
import { contarChats } from "@/lib/whatsapp";
import { modo } from "@/lib/modos";
import { connection } from "next/server";

/** Navegación y menú de usuario dependen de la sesión: se resuelven en el servidor por request. */
async function NavSesion({ variant }: { variant: "rail" | "bar" }) {
  const u = await getUsuarioActual();
  const ocultos = Object.entries(MODULO_DE).filter(([, m]) => !moduloActivo(m)).map(([p]) => p);
  const esperan = puede(u.rol, "chat") && moduloActivo("whatsapp") ? (await contarChats()).espera : 0;
  return <Sidebar rol={u.rol} variant={variant} ocultos={ocultos} esperan={esperan} />;
}

async function Buscador() {
  const u = await getUsuarioActual();
  return <BusquedaRapida pantallas={PANTALLAS.filter((p) => puede(u.rol, p.permiso) && (!MODULO_DE[p.permiso] || moduloActivo(MODULO_DE[p.permiso]!))).map(({ href, label }) => ({ href, label }))} />;
}

async function UsuarioSesion() {
  const u = await getUsuarioActual();
  return <UserMenu nombre={u.nombre} perfil={nombreRol(u)} tieneFoto={u.tieneFoto} />;
}

async function SedeSesion() {
  const [sedes, actual] = await Promise.all([getSedesPermitidas(), getSedeActual()]);
  if (!actual) return null;
  return <SedeSelector sedes={sedes} actual={actual} />;
}

/** Con servicios en modo de prueba, se avisa siempre: nadie debe creer que un mensaje o una factura salieron de verdad. */
async function ModoPrueba() {
  await connection();
  const enPrueba = [modo("whatsapp") === "sandbox" && "WhatsApp", modo("factus") === "sandbox" && "Factus (DIAN)", modo("ia") === "sandbox" && "inteligencia artificial", modo("correo") === "sandbox" && "correo"].filter(Boolean);
  if (!enPrueba.length) return null;
  return (
    <p className="border-b border-line bg-oro-50 px-4 py-1.5 text-[13px] text-ink sm:px-8 lg:px-10 print:hidden">
      <b className="font-semibold">Modo de prueba:</b> <span className="sm:hidden">nada se envía de verdad.</span>
      <span className="hidden sm:inline">{enPrueba.join(", ")}. Nada sale de verdad hasta cargar las credenciales.</span>
    </p>
  );
}

/** La voz es para la doctora y la administración: a las asesoras no les sale. */
async function Agente() {
  const u = await getUsuarioActual();
  const conVoz = puede(u.rol, "clinico");
  return (
    <>
      {conVoz && vozNatural() && <SaludoDelDia />}
      <Ayudante conVoz={conVoz} />
    </>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen bg-frame">
      {/* Riel lateral a toda la altura */}
      {/* Menú lateral a toda la altura: nombre junto a cada icono y desplazamiento propio si no cabe */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-card sm:flex print:!hidden">
        <Link href="/" className="flex shrink-0 items-center justify-center px-5 pb-3 pt-5" aria-label="Dra. Angélica Gnecco, inicio">
          <Image src="/logo.png" alt="Dra. Angélica Gnecco · Centro de medicina estética, dermatología y láser" width={600} height={459} priority className="h-auto w-36" />
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 [scrollbar-width:thin]">
          <Suspense fallback={<EsqueletoMenu />}>
            <NavSesion variant="rail" />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line px-4 before:absolute before:inset-0 before:-z-10 before:bg-card/85 before:backdrop-blur-md sm:gap-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8 lg:px-10 print:hidden">
          <Link href="/" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-[var(--shadow-soft)] sm:hidden" aria-label="Inicio">
            <Image src="/monograma.png" alt="" width={160} height={137} className="h-auto w-full" />
          </Link>
          <Suspense fallback={<BusquedaRapida />}>
            <Buscador />
          </Suspense>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Suspense fallback={<span className="esqueleto hidden h-11 w-40 sm:block" />}>
              <SedeSesion />
            </Suspense>
            <Suspense fallback={null}>
              <Agente />
            </Suspense>
            <Suspense fallback={null}>
              <GuiaPantalla />
            </Suspense>
            <Suspense fallback={<span className="size-10 rounded-full bg-well" />}>
              <UsuarioSesion />
            </Suspense>
          </div>
        </header>

        <Suspense fallback={null}>
          <ModoPrueba />
        </Suspense>
        <main className="min-w-0 flex-1 px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 sm:px-8 sm:pb-12 lg:px-10 print:p-0">{children}</main>
      </div>

      {/* Barra inferior en móvil */}
      <div className="print:hidden">
        <Suspense fallback={null}>
          <NavSesion variant="bar" />
        </Suspense>
      </div>
    </div>
  );
}

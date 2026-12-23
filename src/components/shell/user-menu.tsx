import Link from "next/link";
import { LifeBuoy, LogOut, UserRound } from "@/components/iconos";
import { cerrarSesion } from "@/lib/auth-actions";
import { ROL_LABEL, type Rol } from "@/lib/permisos";

export function UserMenu({ nombre, rol }: { nombre: string; rol: Rol }) {
  const iniciales = nombre
    .replace(/^(Dra?\.)\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl py-1 pl-1 pr-1 transition hover:bg-white hover:shadow-[var(--shadow-soft)] sm:pr-3 [&::-webkit-details-marker]:hidden">
        <span className="grid size-9 place-items-center rounded-[10px] bg-brand text-sm font-bold text-white ">
          {iniciales}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm font-bold leading-tight ">{nombre}</span>
          <span className="block text-[11px] font-medium text-muted">{ROL_LABEL[rol]}</span>
        </span>
      </summary>
      <div className="flotante absolute right-0 z-50 mt-2 w-52 p-1.5">
        <p className="px-3 py-2 text-xs text-muted sm:hidden">
          {nombre} · {ROL_LABEL[rol]}
        </p>
        <Link href="/cuenta" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-ink/80 transition hover:bg-well hover:text-brand">
          <UserRound size={15} /> Editar perfil
        </Link>
        <Link href="/ayuda" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-ink/80 transition hover:bg-well hover:text-brand">
          <LifeBuoy size={15} /> Ayuda y soporte
        </Link>
        <form action={cerrarSesion}>
          <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-ink/80 transition hover:bg-rose-50 hover:text-danger">
            <LogOut size={15} /> Cerrar sesión
          </button>
        </form>
      </div>
    </details>
  );
}

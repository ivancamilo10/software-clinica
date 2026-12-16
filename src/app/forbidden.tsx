import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function Forbidden() {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6">
      <div className="card max-w-md p-8 text-center">
        <span className="icon-tile mx-auto" data-tone="brand">
          <ShieldAlert size={18} strokeWidth={1.6} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">Sin permiso</h1>
        <p className="mt-2 text-sm text-muted">Tu rol no tiene acceso a esta sección. Si lo necesitas, pídeselo al administrador.</p>
        <Link href="/" className="btn-primary mt-6 inline-flex">
          Volver al panel
        </Link>
      </div>
    </div>
  );
}

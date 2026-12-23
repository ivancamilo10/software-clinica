import Link from "next/link";
import { Stethoscope } from "@/components/iconos";
import { cambiarEstadoTurno } from "@/lib/actions";
import type { EstadoTurno } from "@/db/schema";

export { AccionTurno } from "./accion-turno";

/** Botón que cambia el estado de un turno (Confirmar, Llegó, Ausente, Cancelar…). */
export function EstadoBtn({ id, estado, label, icon, subtle }: { id: number; estado: EstadoTurno; label: string; icon: React.ReactNode; subtle?: boolean }) {
  return (
    <form action={cambiarEstadoTurno}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="estado" value={estado} />
      <button
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
          subtle ? "text-muted hover:bg-well hover:text-ink" : "bg-white text-ink shadow-[var(--shadow-soft)] hover:text-brand"
        }`}
      >
        {icon} {label}
      </button>
    </form>
  );
}

/** Lleva directo a la consulta de ese turno (la HC queda ligada al turno y éste pasa a «atendido»). */
export function AtenderBtn({ pacienteId, turnoId, profesionalId }: { pacienteId: number; turnoId: number; profesionalId: number }) {
  return (
    <Link
      href={`/pacientes/${pacienteId}/consulta?turno=${turnoId}&profesional=${profesionalId}`}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white  hover:bg-brand-600"
    >
      <Stethoscope size={14} /> Atender
    </Link>
  );
}

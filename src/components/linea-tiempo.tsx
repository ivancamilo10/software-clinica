import Link from "next/link";
import { CalendarDays, FileSignature, MessageCircle, NotebookPen, Receipt, Smiley, Stethoscope } from "@/components/iconos";
import { fmtFechaHora } from "@/lib/fechas";
import type { Suceso } from "@/lib/linea-tiempo";

const ICONO = { cita: CalendarDays, atencion: Stethoscope, nota: NotebookPen, consentimiento: FileSignature, factura: Receipt, chat: MessageCircle, foto: CalendarDays, aplicacion: Smiley } as const;

export function LineaTiempo({ sucesos }: { sucesos: Suceso[] }) {
  if (!sucesos.length) return <p className="text-sm text-muted">Todavía no hay actividad. Aquí aparecerán sus citas, atenciones, consentimientos, facturas y mensajes.</p>;
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-line">
      {sucesos.map((s, i) => {
        const Icono = ICONO[s.tipo];
        return (
          <li key={i} className="relative flex gap-3">
            <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand">
              <Icono size={15} />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm font-semibold">{s.href ? <Link href={s.href} className="hover:text-brand hover:underline">{s.titulo}</Link> : s.titulo}</p>
              <p className="text-[13px] text-muted">
                {fmtFechaHora(s.fecha)}
                {s.detalle && `, ${s.detalle}`}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

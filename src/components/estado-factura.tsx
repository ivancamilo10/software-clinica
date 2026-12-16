import type { Factura } from "@/db/schema";

const ESTILO: Record<Factura["estado"], [string, string]> = {
  emitida: ["Emitida", "bg-well text-ink"],
  radicada: ["Radicada", "bg-brand-50 text-brand"],
  pagada: ["Pagada", "bg-emerald-50 text-emerald-700"],
  anulada: ["Anulada", "bg-rose-50 text-danger"],
};

export function EstadoFactura({ estado, glosa }: { estado: Factura["estado"]; glosa?: string | null }) {
  const [label, cls] = ESTILO[estado];
  const glosada = estado === "pagada" && Number(glosa ?? 0) > 0;
  return (
    <span className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${glosada ? "bg-amber-50 text-amber-800" : cls}`}>
      {glosada ? "Pagada con glosa" : label}
    </span>
  );
}

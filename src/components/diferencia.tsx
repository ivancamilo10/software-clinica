import { fmtMoneda } from "@/lib/fechas";

/** Resultado de un arqueo: cuadra, sobrante (sobra dinero) o faltante (falta dinero). */
export function Diferencia({ valor }: { valor: number }) {
  if (Math.abs(valor) < 1) return <span className="pill bg-emerald-50 text-emerald-700">Cuadra</span>;
  return (
    <span className={`pill ${valor > 0 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-danger"}`}>
      {valor > 0 ? "Sobrante" : "Faltante"} {fmtMoneda(Math.abs(valor))}
    </span>
  );
}
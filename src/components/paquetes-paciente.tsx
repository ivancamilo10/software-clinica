import Link from "next/link";
import { PackProgreso } from "@/components/pack-progreso";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtMoneda, fmtVence } from "@/lib/fechas";
import type { packsDePaciente, packsParaVender } from "@/lib/packs";
import { venderPack } from "@/lib/packs-actions";

/** Paquetes del paciente con su avance, y venta de uno nuevo. */
export function PaquetesPaciente({ pacienteId, packs, catalogo, saldo = 0 }: { pacienteId: number; packs: Awaited<ReturnType<typeof packsDePaciente>>; catalogo: Awaited<ReturnType<typeof packsParaVender>>; saldo?: number }) {
  return (
<section className="space-y-4">
            <h2 className="section-title">Paquetes de sesiones</h2>
            <div className="card space-y-2 p-3">
              {packs.map((x) => (
                <Link key={x.v.id} href={`/packs/${x.v.id}`} className={`block rounded-xl bg-well/60 p-3 hover:ring-1 hover:ring-brand ${x.v.anulado ? "opacity-50" : ""}`}>
                  <p className="flex justify-between gap-2 text-[13px] font-semibold">
                    <span className="truncate">{x.pack}</span>
                    <span className="shrink-0 text-[11px] font-normal text-muted">{x.v.anulado ? "Anulado" : fmtVence(x.v.venceEn)}</span>
                  </p>
                  <div className="mt-2">
                    <PackProgreso sesiones={x.v.sesiones} consumidas={x.consumidas} agendadas={x.agendadas} />
                  </div>
                </Link>
              ))}
              {catalogo.length > 0 && (
                <ActionForm action={venderPack} className="space-y-2 rounded-xl border border-dashed border-line p-3">
                  <input type="hidden" name="pacienteId" value={pacienteId} />
                  <select name="packId" className="input" required defaultValue="">
                    <option value="" disabled>
                      Vender un paquete…
                    </option>
                    {catalogo.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} · {fmtMoneda(c.precio)}
                      </option>
                    ))}
                  </select>
                  <select name="metodo" className="input" defaultValue="tarjeta" aria-label="Medio de pago">
                    <option value="efectivo">Efectivo</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="transferencia">Transferencia</option>
                    {saldo > 0 && <option value="saldo">Saldo a favor ({fmtMoneda(saldo)})</option>}
                  </select>
                  <SubmitButton>Cobrar y crear paquete</SubmitButton>
                </ActionForm>
              )}
            </div>
          </section>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft, EyeOff } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { getCajaAbierta, resumenCaja } from "@/lib/caja";
import { cerrarCaja } from "@/lib/caja-actions";
import { DENOMINACIONES } from "@/lib/arqueo";
import { puede } from "@/lib/permisos";
import { Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtFecha, fmtMoneda, horaHHMM } from "@/lib/fechas";

export const metadata: Metadata = { title: "Arqueo y cierre de caja" };

export default async function CierrePage() {
  await connection();
  const u = await requerir("caja");
  const sede = await requerirSede();
  const abierta = await getCajaAbierta(sede.id);
  if (!abierta) redirect("/caja");
  const r = (await resumenCaja(abierta.c.id))!;
  const verEsperado = puede(u.rol, "verEsperado");
  const otros = r.porMetodo.filter((p) => p.metodo !== "efectivo");

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/caja" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand">
        <ArrowLeft size={15} /> Volver a caja
      </Link>
      <PageHeader
        title="Arqueo y cierre de caja"
        subtitle={`${sede.nombre} · abierta el ${fmtFecha(abierta.c.abiertaEn)} a las ${horaHHMM(abierta.c.abiertaEn)} por ${abierta.abrio}`}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ActionForm action={cerrarCaja} className="card space-y-5 p-6">
          <input type="hidden" name="cajaId" value={abierta.c.id} />
          <div>
            <h2 className="section-title">Conteo de efectivo</h2>
            <p className="mt-1 text-sm text-muted">Cuenta los billetes y monedas que hay físicamente en la caja (incluida la base) y escribe cuántos hay de cada uno.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {DENOMINACIONES.map((d) => (
              <Field key={d} label={`${d >= 2000 ? "Billete" : "Moneda"} ${fmtMoneda(d)}`}>
                <input name={`d${d}`} type="number" min={0} step={1} inputMode="numeric" className="input" placeholder="0" />
              </Field>
            ))}
          </div>
          <Field label="Observaciones" hint="Obligatorias si el conteo no cuadra con lo esperado.">
            <textarea name="observaciones" className="input" placeholder="Ej. se dio mal un cambio de $2.000" />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Cerrar caja</SubmitButton>
          </div>
        </ActionForm>

        <aside className="space-y-4">
          <div className="card space-y-3 p-5 text-sm">
            <h2 className="section-title">Movimientos de esta caja</h2>
            <dl className="space-y-2">
              <div className="flex justify-between">
                <dt className="text-muted">Base inicial</dt>
                <dd className="font-semibold tabular-nums">{fmtMoneda(r.base)}</dd>
              </div>
              {verEsperado && <div className="flex justify-between">
                <dt className="text-muted">Cobros en efectivo</dt>
                <dd className="font-semibold tabular-nums">+{fmtMoneda(r.efectivoCobrado)}</dd>
              </div>}
              {verEsperado && <div className="flex justify-between">
                <dt className="text-muted">Egresos en efectivo ({r.egresos.filter((e) => e.metodo === "efectivo").length})</dt>
                <dd className="font-semibold tabular-nums text-danger">−{fmtMoneda(r.egresosEfectivo)}</dd>
              </div>}
              <div className="flex justify-between border-t border-line pt-2">
                <dt className="font-semibold">Efectivo esperado</dt>
                <dd className="font-bold tabular-nums text-brand">
                  {verEsperado ? (
                    fmtMoneda(r.efectivoEsperado)
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                      <EyeOff size={13} /> se ve al cerrar
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
          {verEsperado && otros.length > 0 && (
            <div className="card space-y-2 p-5 text-sm">
              <h3 className="font-semibold">Otros medios (no se cuentan)</h3>
              {otros.map((p) => (
                <div key={p.metodo} className="flex justify-between text-muted">
                  <span className="capitalize">
                    {p.metodo} · {p.n}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{fmtMoneda(p.total)}</span>
                </div>
              ))}
              <p className="text-xs text-muted">Se concilian con el extracto del banco o del datáfono.</p>
            </div>
          )}
          {!verEsperado && (
            <p className="text-xs text-muted">
              <b>Arqueo ciego:</b> quien cuenta no ve el monto esperado, así cuenta lo que hay de verdad y no lo que debería haber.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { METODO_PAGO } from "@/lib/cuenta";
import { saldoDe } from "@/lib/saldo";
import { puede } from "@/lib/permisos";
import { ESTADOS_PRESUPUESTO, getPresupuesto } from "@/lib/presupuestos";
import { cambiarEstadoPresupuesto, cobrarPresupuesto } from "@/lib/presupuestos-actions";
import { ActionForm } from "@/components/ui/action-form";
import { BotonImprimir } from "@/components/boton-imprimir";
import { fmtFecha, fmtFechaHora, fmtMoneda } from "@/lib/fechas";

export const metadata: Metadata = { title: "Presupuesto" };

export default async function PresupuestoPage({ params }: PageProps<"/presupuestos/[id]">) {
  const u = await requerir("presupuestos");
  const { id } = await params;
  const [x, [org]] = await Promise.all([getPresupuesto(Number(id)), db.select().from(schema.organizacion).limit(1)]);
  if (!x) notFound();
  const saldo = await saldoDe(x.pacienteId);
  const e = ESTADOS_PRESUPUESTO[x.p.estado as keyof typeof ESTADOS_PRESUPUESTO];
  const puedeCobrar = puede(u.rol, "caja") && x.p.estado === "aceptado" && x.saldo > 0;

  const cambio = (estado: string, label: string, subtle?: boolean) => (
    <ActionForm action={cambiarEstadoPresupuesto} key={estado}>
      <input type="hidden" name="id" value={x.p.id} />
      <input type="hidden" name="estado" value={estado} />
      <button className={subtle ? "btn-ghost" : "btn-primary"}>{label}</button>
    </ActionForm>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 print:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/pacientes/${x.pacienteId}`} className="btn-ghost">
          <ArrowLeft size={15} /> Ficha del paciente
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {x.p.estado === "borrador" && cambio("enviado", "Marcar como presentado", true)}
          {(x.p.estado === "borrador" || x.p.estado === "enviado") && cambio("aceptado", "El paciente acepta")}
          {x.p.estado === "enviado" && cambio("rechazado", "Rechazado", true)}
          {x.p.estado !== "anulado" && x.p.estado !== "rechazado" && cambio("anulado", "Anular", true)}
          <BotonImprimir />
        </div>
      </div>

      <header className="border-b-2 border-ink pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo estático para impresión */}
        <img src="/logo.png" alt="" className="mb-2 h-16 w-auto" />
        <p className="text-lg font-bold tracking-tight">{org?.nombre ?? "Dra. Angélica Gnecco"}</p>
        <p className="text-xs text-muted">{[org?.nit && `NIT ${org.nit}`, org?.direccion, org?.telefono].filter(Boolean).join(" · ")}</p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Presupuesto #{x.p.id}</h1>
            <p className="text-sm font-medium">{x.p.titulo}</p>
          </div>
          <span className={`pill ${e.cls} print:border`}>{e.label}</span>
        </div>
      </header>

      <section className="grid gap-1 text-sm sm:grid-cols-2">
        <p>
          <span className="text-muted">Paciente: </span>
          <b>{x.paciente}</b> · {x.tipoDocumento} {x.documento}
        </p>
        <p>
          <span className="text-muted">Fecha: </span>
          {fmtFechaHora(x.p.creadoEn)}
        </p>
        {x.profesional && (
          <p>
            <span className="text-muted">Profesional: </span>
            {x.profesional}
          </p>
        )}
        {x.p.venceEn && (
          <p>
            <span className="text-muted">Válido hasta: </span>
            {fmtFecha(new Date(`${x.p.venceEn}T12:00:00-05:00`))}
          </p>
        )}
      </section>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink text-left text-xs uppercase tracking-wide text-muted">
            <th className="py-2">Descripción</th>
            <th className="py-2 text-right">Cant.</th>
            <th className="py-2 text-right">Precio</th>
            <th className="py-2 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {x.items.map((i) => (
            <tr key={i.id} className="border-b border-line">
              <td className="py-2">{i.descripcion}</td>
              <td className="py-2 text-right tabular-nums">{i.cantidad}</td>
              <td className="py-2 text-right tabular-nums">{fmtMoneda(i.precioUnitario)}</td>
              <td className="py-2 text-right tabular-nums">{fmtMoneda(i.cantidad * Number(i.precioUnitario))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto grid max-w-xs gap-1 text-sm">
        <p className="flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular-nums">{fmtMoneda(x.subtotal)}</span></p>
        {Number(x.p.descuento) > 0 && (
          <p className="flex justify-between"><span className="text-muted">Descuento</span><span className="tabular-nums">− {fmtMoneda(x.p.descuento)}</span></p>
        )}
        <p className="flex justify-between border-t border-ink pt-1 text-base font-bold"><span>Total</span><span className="tabular-nums">{fmtMoneda(x.total)}</span></p>
        {x.p.estado === "aceptado" && (
          <>
            <p className="flex justify-between"><span className="text-muted">Abonado</span><span className="tabular-nums">{fmtMoneda(x.abonado)}</span></p>
            <p className="flex justify-between font-semibold"><span>Saldo</span><span className="tabular-nums">{fmtMoneda(x.saldo)}</span></p>
          </>
        )}
      </div>

      {x.p.notas && <p className="whitespace-pre-line rounded-xl bg-well/60 p-4 text-sm print:border">{x.p.notas}</p>}

      {x.abonos.length > 0 && (
        <section className="space-y-2">
          <h2 className="section-title">Abonos</h2>
          <ul className="card divide-y divide-line/60 p-2 text-sm">
            {x.abonos.map((a) => (
              <li key={a.id} className="flex items-center justify-between px-3 py-2">
                <span>
                  {fmtFechaHora(a.fecha)} · {METODO_PAGO[a.metodo]}
                  {a.estado !== "pagado" && <b className="ml-2 text-danger">{a.estado}</b>}
                </span>
                <b className="tabular-nums">{fmtMoneda(a.monto)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      {puedeCobrar && (
        <section className="space-y-3 print:hidden">
          <h2 className="section-title">Cobrar abono</h2>
          <ActionForm action={cobrarPresupuesto} className="card flex flex-wrap items-end gap-3 p-4">
            <input type="hidden" name="id" value={x.p.id} />
            <label className="flex flex-col gap-1.5">
              <span className="label">Monto</span>
              <input name="monto" type="number" min={1} max={x.saldo} step="any" defaultValue={x.saldo} className="input w-44" required />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="label">Método</span>
              <select name="metodo" className="input w-44" defaultValue="efectivo">
                <option value="efectivo">Efectivo</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="transferencia">Transferencia</option>
                {saldo > 0 && <option value="saldo">Saldo a favor ({fmtMoneda(saldo)})</option>}
              </select>
            </label>
            <button className="btn-primary">Registrar pago</button>
          </ActionForm>
        </section>
      )}
    </div>
  );
}

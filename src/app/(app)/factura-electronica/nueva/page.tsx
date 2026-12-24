import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { borradorDesdeTurno, borradorDesdeVenta, clienteDePaciente, impideSalud } from "@/lib/fe";
import { getConfig } from "@/lib/configuracion";
import { getPaciente } from "@/lib/queries";
import { crearFactura } from "@/lib/fe-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Aviso, PageHeader } from "@/components/ui";
import { ClienteFactura, LineasFactura } from "@/components/factura-form";

export const metadata: Metadata = { title: "Nueva factura electrónica" };

export default async function NuevaFacturaPage({ searchParams }: PageProps<"/factura-electronica/nueva">) {
  await requerir("emitirFactura");
  const sp = await searchParams;
  const n = (k: string) => (typeof sp[k] === "string" ? Number(sp[k]) || undefined : undefined);
  const [turno, venta, paciente] = [n("turno"), n("venta"), n("paciente")];
  const base = turno ? await borradorDesdeTurno(turno) : venta ? await borradorDesdeVenta(venta) : null;
  const p = !base && paciente ? await getPaciente(paciente) : null;
  const cliente = base?.cliente ?? (p ? clienteDePaciente(p.paciente) : undefined);

  const [emisor, motivoSalud] = turno && base ? await Promise.all([getConfig("emisor"), impideSalud(turno, base.lineas)]) : [null, null];

  return (
    <div className="max-w-4xl">
      <PageHeader title="Nueva factura" subtitle={turno ? "De una atención. Revisa los datos antes de crearla." : venta ? "De una venta de productos." : "Factura libre: escribe el cliente y lo que se cobra."} />
      {(turno || venta) && !base && <Aviso tono="error" className="mb-5">Esa cita o venta ya no está disponible.</Aviso>}
      <ActionForm action={crearFactura} className="space-y-6">
        {turno && <input type="hidden" name="turnoId" value={turno} />}
        {venta && <input type="hidden" name="ventaId" value={venta} />}
        {p && <input type="hidden" name="pacienteId" value={p.paciente.id} />}
        {emisor && (
          <section className="card p-6">
            <label className={`flex items-start gap-3 ${motivoSalud ? "" : "cursor-pointer"}`}>
              <input type="checkbox" name="salud" className="mt-1 size-4" defaultChecked={emisor.sectorSalud && !motivoSalud} disabled={!!motivoSalud} />
              <span>
                <span className="block font-semibold">Factura del sector salud</span>
                <span className="block text-sm text-muted">{motivoSalud ?? "Para atenciones que se reportan con RIPS. Lleva el código de prestador y los datos de esta cita."}</span>
              </span>
            </label>
          </section>
        )}
        <section className="card p-6">
          <h2 className="section-title mb-4">Cliente</h2>
          <ClienteFactura c={cliente} metodoPago={base?.metodoPago} />
        </section>
        <section className="card p-6">
          <h2 className="section-title mb-1">Qué se cobra</h2>
          <p className="mb-4 text-sm text-muted">Los precios incluyen el IVA. Los servicios de salud están excluidos; los de estética suelen llevar 19 %.</p>
          <LineasFactura iniciales={base?.lineas} />
        </section>
        <div className="flex justify-end">
          <SubmitButton>Crear borrador</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

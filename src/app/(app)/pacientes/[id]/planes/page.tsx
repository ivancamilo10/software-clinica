import type { Metadata } from "next";
import Link from "next/link";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { PaquetesPaciente } from "@/components/paquetes-paciente";
import { Empty } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { fmtFecha, fmtMoneda } from "@/lib/fechas";
import { packsDePaciente, packsParaVender } from "@/lib/packs";
import { puede } from "@/lib/permisos";
import { ESTADOS_PRESUPUESTO, listPresupuestos } from "@/lib/presupuestos";
import { saldoDe } from "@/lib/saldo";

export const metadata: Metadata = { title: "Planes y presupuestos" };

export default async function PlanesPage({ params }: PageProps<"/pacientes/[id]/planes">) {
  const u = await requerir("presupuestos");
  const id = Number((await params).id);
  const verPacks = puede(u.rol, "packs");
  const [presupuestos, packs, catalogo, saldo] = await Promise.all([listPresupuestos({ pacienteId: id }), verPacks ? packsDePaciente(id) : [], verPacks && puede(u.rol, "caja") ? packsParaVender() : [], saldoDe(id)]);
  return (
    <div className="space-y-8">
      <CabeceraPaciente id={id} u={u} activa="planes" />
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">Presupuestos</h2>
            <Link href={`/presupuestos/nuevo?paciente=${id}`} className="btn-primary">
              Nuevo presupuesto
            </Link>
          </div>
          {presupuestos.length === 0 ? (
            <div className="card"><Empty>Sin presupuestos.</Empty></div>
          ) : (
            <ul className="card divide-y divide-line px-5">
              {presupuestos.map((x) => {
                const e = ESTADOS_PRESUPUESTO[x.p.estado as keyof typeof ESTADOS_PRESUPUESTO];
                return (
                  <li key={x.p.id}>
                    <Link href={`/presupuestos/${x.p.id}`} className="group flex flex-wrap items-center justify-between gap-3 py-4">
                      <span className="min-w-0">
                        <span className="block font-semibold group-hover:text-brand">{x.p.titulo}</span>
                        <span className="block text-sm text-muted">
                          {fmtFecha(x.p.creadoEn)}. {x.p.estado === "aceptado" ? `Pagado ${fmtMoneda(Number(x.abonado))} de ${fmtMoneda(x.total)}` : fmtMoneda(x.total)}
                        </span>
                      </span>
                      <span className={`pill ${e.cls}`}>{e.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {verPacks && <PaquetesPaciente pacienteId={id} packs={packs} catalogo={catalogo} saldo={saldo} />}
      </div>
    </div>
  );
}

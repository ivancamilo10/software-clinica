import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { pacientePorId } from "@/lib/buscar-actions";
import { listProfesionales } from "@/lib/queries";
import { serviciosParaPresupuesto } from "@/lib/presupuestos";
import { PageHeader } from "@/components/ui";
import { PresupuestoForm } from "@/components/presupuesto-form";

export const metadata: Metadata = { title: "Nuevo presupuesto" };

export default async function NuevoPresupuestoPage({ searchParams }: PageProps<"/presupuestos/nuevo">) {
  await requerir("presupuestos");
  const sede = await requerirSede();
  const { paciente } = await searchParams;
  const [inicial, servicios, pros] = await Promise.all([
    typeof paciente === "string" && Number(paciente) ? pacientePorId(Number(paciente)) : null,
    serviciosParaPresupuesto(),
    listProfesionales({ soloActivos: true, sedeId: sede.id }),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Nuevo presupuesto" subtitle="Arma la propuesta de tratamiento. El paciente la acepta y se cobra por abonos desde la caja." />
      <PresupuestoForm inicial={inicial} servicios={servicios} profesionales={pros.map(({ p }) => ({ id: p.id, nombre: p.nombre }))} />
    </div>
  );
}

import { notFound } from "next/navigation";
import { requerir } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { PacienteForm } from "@/components/paciente-form";
import { getPaciente } from "@/lib/queries";

export default async function EditarPacientePage({ params }: PageProps<"/pacientes/[id]/editar">) {
  await requerir("editarPaciente");
  const { id } = await params;
  const data = await getPaciente(Number(id));
  if (!data) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Editar paciente" subtitle={`${data.paciente.nombres} ${data.paciente.apellidos}`} />
      <PacienteForm p={data.paciente} />
    </div>
  );
}

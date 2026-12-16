import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { PacienteForm } from "@/components/paciente-form";

export const metadata: Metadata = { title: "Nuevo paciente" };

export default async function NuevoPacientePage() {
  await requerir("editarPaciente");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Nuevo paciente" subtitle="Datos de admisión. Los campos con * son obligatorios." />
      <PacienteForm />
    </div>
  );
}

import type { Metadata } from "next";
import { ImportarPacientes } from "@/components/importar-pacientes";
import { PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Importar pacientes" };

export default async function ImportarPage() {
  await requerir("configuracion");
  return (
    <div className="max-w-6xl">
      <PageHeader title="Importar pacientes de Excel" subtitle="Trae los pacientes que ya tienes, con su saldo a favor y lo que deben. Nada se guarda hasta que lo revises." />
      <ImportarPacientes hoy={hoyISO()} />
    </div>
  );
}

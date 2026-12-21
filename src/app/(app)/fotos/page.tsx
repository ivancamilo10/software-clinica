import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { pacientePorId } from "@/lib/buscar-actions";
import { PageHeader } from "@/components/ui";
import { CamaraFotos } from "@/components/camara-fotos";

export const metadata: Metadata = { title: "Fotos antes y después" };

export default async function FotosPage({ searchParams }: PageProps<"/fotos">) {
  await requerir("fotos");
  const { paciente } = await searchParams;
  const inicial = typeof paciente === "string" && Number(paciente) ? await pacientePorId(Number(paciente)) : null;
  return (
    <div className="space-y-6">
      <PageHeader title="Fotos antes y después" subtitle="Toma la foto, elige al cliente y envía: queda guardada en su ficha. Solo se aceptan fotos de clientes con el consentimiento fotográfico firmado." />
      <CamaraFotos inicial={inicial} />
    </div>
  );
}

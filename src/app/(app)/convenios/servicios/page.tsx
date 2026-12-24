import type { Metadata } from "next";
import { connection } from "next/server";
import { CargarServicios } from "@/components/cargar-servicios";
import { LinkButton, PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { modeloDelAyudante } from "@/lib/ayudante-modelo";

export const metadata: Metadata = { title: "Agregar servicios" };

export default async function ServiciosPage() {
  await connection();
  await requerir("convenios");
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Agregar servicios" subtitle="Pega tu lista de precios tal como la tengas. Se arman todos los servicios y tú revisas antes de guardar." action={<LinkButton href="/convenios" variant="ghost">Convenios y tarifas</LinkButton>} />
      <CargarServicios ia={!!modeloDelAyudante()} />
    </div>
  );
}

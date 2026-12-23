import type { Metadata } from "next";
import Link from "next/link";
import { Vitrina } from "@/components/vitrina";
import { PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { getVitrina } from "@/lib/vitrina";
import { tiempoEntre } from "@/lib/zonas-foto";

export const metadata: Metadata = { title: "Vitrina de resultados" };

export default async function VitrinaPage() {
  await requerir("fotos");
  const casos = await getVitrina();
  return (
    <div>
      <PageHeader title="Vitrina de resultados" subtitle="Resultados reales para mostrar en consulta, sin nombres. Sólo salen los pacientes que lo autorizaron por escrito." />
      {casos.length ? (
        <Vitrina casos={casos.map((c) => ({ ...c, tiempo: tiempoEntre(c.antesFecha, c.despuesFecha) }))} />
      ) : (
        <div className="card space-y-4 p-8 sm:p-10">
          <h2 className="section-title">Todavía no hay casos</h2>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Abre la galería de un paciente que ya tenga foto de antes y de después.</li>
            <li>Pulsa «Compartir» y pídele que firme la autorización para mostrar sus resultados.</li>
            <li>Pulsa «Agregar a la vitrina».</li>
          </ol>
          <Link href="/pacientes" className="btn-primary w-fit">
            Buscar un paciente
          </Link>
        </div>
      )}
    </div>
  );
}

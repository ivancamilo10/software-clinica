import type { Metadata } from "next";
import Link from "next/link";
import { Vitrina } from "@/components/vitrina";
import { PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { DeLaGaleria } from "@/components/de-la-galeria";
import { candidatosVitrina, getVitrina } from "@/lib/vitrina";
import { tiempoEntre } from "@/lib/zonas-foto";

export const metadata: Metadata = { title: "Vitrina de resultados" };

export default async function VitrinaPage() {
  await requerir("fotos");
  const [casos, candidatos] = await Promise.all([getVitrina(), candidatosVitrina()]);
  return (
    <div>
      <PageHeader title="Vitrina de resultados" subtitle="Antes y después de la galería de tus pacientes, sin nombres. Sólo salen los que lo autorizaron por escrito." />
      {casos[0]?.ejemplo && <p className="mb-5 max-w-[70ch] text-sm text-muted">Este caso es una ilustración de ejemplo. Desaparece solo cuando agregues el primero de un paciente.</p>}
      <DeLaGaleria candidatos={candidatos.map((c) => ({ ...c, tiempo: tiempoEntre(c.antes.fecha, c.despues.fecha) }))} />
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

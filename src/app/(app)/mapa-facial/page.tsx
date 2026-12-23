import type { Metadata } from "next";
import Link from "next/link";
import { MapaFacial } from "@/components/mapa-facial";
import { PageHeader } from "@/components/ui";
import { insumosConLotes } from "@/lib/aplicaciones";
import { requerir } from "@/lib/auth";
import { hoyISO } from "@/lib/fechas";
import { pacientesDeHoy } from "@/lib/fotos";
import { requerirSede } from "@/lib/sede";

export const metadata: Metadata = { title: "Mapa facial" };

/** Entrada al mapa: los pacientes de hoy y un rostro para practicar, que no guarda nada. */
export default async function MapaFacialPage() {
  const u = await requerir("consultar");
  const sede = await requerirSede();
  const [deHoy, insumos] = await Promise.all([pacientesDeHoy(sede.id, u.profesionalId), insumosConLotes(sede.id)]);
  return (
    <div className="space-y-6">
      <PageHeader title="Mapa facial" subtitle="Toxina, rellenos y bioestimuladores: marca dónde, cuánto y de qué lote. El sistema suma y guarda; la dosis la decides tú." />
      <section className="card space-y-3 p-5">
        <h2 className="section-title">Tus pacientes de hoy</h2>
        {deHoy.length === 0 ? (
          <p className="text-muted">
            Hoy no tienes citas en esta sede. Para registrar a alguien, <Link href="/pacientes" className="font-semibold text-brand hover:underline">busca al paciente</Link> y, en su ficha, toca la pestaña «Mapa facial».
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {deHoy.map((p) => (
              <li key={p.id}>
                <Link href={`/pacientes/${p.id}/mapa-facial`} className="ficha-foto gap-2">
                  {p.nombre} <span className="font-normal text-muted">{p.hora}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div>
        <h2 className="text-2xl font-semibold">Practica aquí</h2>
        <p className="mb-4 mt-1 text-muted">Este rostro es de prueba: nada de lo que marques se guarda.</p>
        <MapaFacial insumos={insumos} hoy={hoyISO()} />
      </div>
    </div>
  );
}

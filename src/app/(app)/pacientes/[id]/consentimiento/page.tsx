import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FileSignature } from "lucide-react";
import { requerir } from "@/lib/auth";
import { getPaciente } from "@/lib/queries";
import { getNombreClinica, getPlantilla, listPlantillas } from "@/lib/consentimientos";
import { nombreTipo } from "@/lib/consentimiento-texto";
import { fmtFecha } from "@/lib/fechas";
import { PageHeader } from "@/components/ui";
import { ConsentimientoForm } from "@/components/consentimiento-form";

export const metadata: Metadata = { title: "Consentimiento informado" };

export default async function NuevoConsentimientoPage({ params, searchParams }: PageProps<"/pacientes/[id]/consentimiento">) {
  await requerir("consentimientos");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const plantillaId = typeof sp.plantilla === "string" ? Number(sp.plantilla) || undefined : undefined;
  const [data, plantilla, plantillas, clinica] = await Promise.all([
    getPaciente(Number(id)),
    plantillaId ? getPlantilla(plantillaId) : null,
    plantillaId ? [] : listPlantillas({ soloActivas: true }),
    getNombreClinica(),
  ]);
  if (!data) notFound();
  const p = data.paciente;
  const elegida = plantilla?.activa ? plantilla : null;

  return (
    <div className="max-w-3xl">
      <PageHeader title="Consentimiento informado" subtitle={`${p.nombres} ${p.apellidos} · ${p.tipoDocumento} ${p.documento}`} />

      {!elegida ? (
        <section className="space-y-3">
          <h2 className="section-title">¿Qué consentimiento va a firmar?</h2>
          {plantillas.length === 0 && <p className="text-sm text-muted">No hay textos de consentimiento activos. Pide al administrador que los configure.</p>}
          {plantillas.map((t) => (
            <Link key={t.id} href={`/pacientes/${p.id}/consentimiento?plantilla=${t.id}`} className="card card-hover flex items-center gap-4 p-4">
              <span className="icon-tile" data-tone="brand">
                <FileSignature size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t.nombre}</span>
                <span className="block text-xs text-muted">{nombreTipo(t.tipo)}</span>
              </span>
              <span className="text-xs font-semibold text-brand">Elegir</span>
            </Link>
          ))}
        </section>
      ) : (
        <ConsentimientoForm
          pacienteId={p.id}
          plantillaId={elegida.id}
          texto={elegida.texto}
          esProcedimiento={elegida.tipo === "procedimiento"}
          variables={{ paciente: `${p.nombres} ${p.apellidos}`, documento: `${p.tipoDocumento} ${p.documento}`, clinica, fecha: fmtFecha(new Date()) }}
        />
      )}
    </div>
  );
}

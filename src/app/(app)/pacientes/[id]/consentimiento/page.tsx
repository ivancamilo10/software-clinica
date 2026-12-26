import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FileSignature } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { getPaciente, getTurno } from "@/lib/queries";
import { serviciosConSalas } from "@/lib/salas";
import { solicitarFirma } from "@/lib/consentimientos-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { getConsentimientosPaciente, getNombreClinica, getPlantilla, listPlantillas } from "@/lib/consentimientos";
import { nombreTipo } from "@/lib/consentimiento-texto";
import { fmtFecha } from "@/lib/fechas";
import { Field, PageHeader } from "@/components/ui";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { ConsentimientoForm } from "@/components/consentimiento-form";

export const metadata: Metadata = { title: "Consentimiento informado" };

export default async function NuevoConsentimientoPage({ params, searchParams }: PageProps<"/pacientes/[id]/consentimiento">) {
  const u = await requerir("consentimientos");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  // Desde una cita: se propone el consentimiento que exige su servicio, con el procedimiento ya escrito.
  const turno = typeof sp.turno === "string" ? await getTurno(Number(sp.turno) || 0) : null;
  const deCita = turno && turno.pacienteId === Number(id) ? turno : null;
  const servicio = deCita?.servicioId ? (await serviciosConSalas()).find((x) => x.id === deCita.servicioId) : undefined;
  const plantillaId = (typeof sp.plantilla === "string" ? Number(sp.plantilla) || undefined : undefined) ?? servicio?.plantillaConsentimientoId ?? undefined;
  // Desde la cámara (?tipo=imagenes) se abre directo el texto de fotos.
  const deTipo = !plantillaId && typeof sp.tipo === "string" ? (await listPlantillas({ soloActivas: true })).filter((t) => t.tipo === sp.tipo) : [];
  const elegidaId = plantillaId ?? (deTipo.length === 1 ? deTipo[0].id : undefined);
  const [data, plantilla, plantillas, clinica, firmados] = await Promise.all([
    getPaciente(Number(id)),
    elegidaId ? getPlantilla(elegidaId) : null,
    elegidaId ? [] : listPlantillas({ soloActivas: true }),
    getNombreClinica(),
    elegidaId ? [] : getConsentimientosPaciente(Number(id)),
  ]);
  if (!data) notFound();
  const p = data.paciente;
  const elegida = plantilla?.activa ? plantilla : null;

  if (!elegida)
    return (
      <div className="space-y-8">
        <CabeceraPaciente id={p.id} u={u} activa="consentimiento" />
        <div className="grid gap-8 xl:grid-cols-2">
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
          <section className="space-y-3">
            <h2 className="section-title">Ya firmados</h2>
            {firmados.length === 0 && <p className="text-sm text-muted">Todavía no ha firmado ninguno.</p>}
            {firmados.map((c) => (
              <Link key={c.id} href={`/pacientes/${p.id}/consentimiento/${c.id}`} className="card card-hover flex items-center gap-4 p-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.titulo}</span>
                  <span className="block text-xs text-muted">
                    {fmtFecha(c.fecha)}
                    {c.procedimiento && `, ${c.procedimiento}`}
                  </span>
                </span>
                <span className={`pill ${c.decision === "acepta" && !c.revocadoEn ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-danger"}`}>{c.revocadoEn ? "Revocado" : c.decision === "acepta" ? "Acepta" : "No acepta"}</span>
              </Link>
            ))}
          </section>
        </div>
      </div>
    );

  return (
    <div className="max-w-3xl">
      <PageHeader title="Consentimiento informado" subtitle={`${p.nombres} ${p.apellidos} · ${p.tipoDocumento} ${p.documento}`} />

          <details className="card mb-6 p-4">
            <summary className="cursor-pointer font-semibold text-brand">¿El paciente no está aquí? Envíale el enlace para firmar desde su celular</summary>
            <ActionForm action={solicitarFirma} exito="Enlace enviado por WhatsApp. Lo verás como pendiente en la ficha hasta que firme." className="mt-4 space-y-3">
              <input type="hidden" name="pacienteId" value={p.id} />
              <input type="hidden" name="plantillaId" value={elegida.id} />
              {deCita && <input type="hidden" name="turnoId" value={deCita.id} />}
              {elegida.tipo === "procedimiento" && (
                <Field label="Procedimiento">
                  <input name="procedimiento" className="input" defaultValue={servicio?.nombre} required maxLength={200} />
                </Field>
              )}
              <SubmitButton>Enviar por WhatsApp</SubmitButton>
            </ActionForm>
          </details>
        <ConsentimientoForm
          pacienteId={p.id}
          plantillaId={elegida.id}
          turnoId={deCita?.id}
          procedimientoInicial={servicio?.nombre}
          texto={elegida.texto}
          esProcedimiento={elegida.tipo === "procedimiento"}
          variables={{ paciente: `${p.nombres} ${p.apellidos}`, documento: `${p.tipoDocumento} ${p.documento}`, clinica, fecha: fmtFecha(new Date()) }}
        />
    </div>
  );
}

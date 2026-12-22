import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { getConsentimientosPaciente, tieneAutorizacionDatos } from "@/lib/consentimientos";
import { modoIA } from "@/lib/ia";
import type { Metadata } from "next";
import { AlertTriangle, History } from "lucide-react";
import { accesoHC, auditar, getUltimaConsulta } from "@/lib/hc";
import { requerir } from "@/lib/auth";
import { getPaciente, getTurno } from "@/lib/queries";
import { ConsultaForm } from "@/components/consulta-form";
import { edad, fmtFecha } from "@/lib/fechas";

export const metadata: Metadata = { title: "Nueva consulta" };

export default async function NuevaConsultaPage({ params, searchParams }: PageProps<"/pacientes/[id]/consulta">) {
  const u = await requerir("consultar");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const turnoId = typeof sp.turno === "string" ? Number(sp.turno) || undefined : undefined;
  const pacienteId = Number(id);
  // Todo en paralelo: una sola espera de red en lugar de cuatro seguidas.
  const [data, acceso, turno, ultima, consentimientos] = await Promise.all([
    getPaciente(pacienteId),
    accesoHC(u, pacienteId),
    turnoId ? getTurno(turnoId) : null,
    getUltimaConsulta(pacienteId),
    getConsentimientosPaciente(pacienteId),
  ]);
  const ia = modoIA() === "sin_clave" ? "sin_clave" : (await tieneAutorizacionDatos(pacienteId)) ? "lista" : "sin_autorizacion";
  const conConsentimiento = consentimientos.some((c) => (c.tipo === "atencion" || c.tipo === "procedimiento") && c.decision === "acepta" && !c.revocadoEn);
  if (!data) notFound();
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó registrar una consulta sin ser tratante" });
    forbidden();
  }
  const p = data.paciente;
  const t = turno && turno.pacienteId === p.id ? turno : null;
  const años = edad(p.fechaNacimiento);

  return (
    <div className="max-w-4xl">
      <div className="mb-6 space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Nueva consulta</p>
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-[30px]">
            {p.nombres} {p.apellidos}
          </h1>
          <p className="mt-1 text-sm font-medium text-muted">
            {[`${p.tipoDocumento} ${p.documento}`, años != null && `${años} años`, p.sexo && (p.sexo === "F" ? "Femenino" : p.sexo === "M" ? "Masculino" : "Otro"), p.grupoSanguineo && `RH ${p.grupoSanguineo}`, data.cobertura ?? "Particular"].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!conConsentimiento && (
          <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <AlertTriangle size={16} /> Sin consentimiento informado vigente. No registres procedimientos sin él.
            <Link href={`/pacientes/${p.id}/consentimiento`} className="underline">
              Firmar ahora
            </Link>
          </p>
        )}
        {p.alergias && (
          <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">
            <AlertTriangle size={16} /> Alergias: {p.alergias}
          </p>
        )}
        {ultima && (
          <details className="card text-sm">
            <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 font-semibold">
              <History size={15} className="text-brand" />
              Última consulta · {fmtFecha(ultima.fecha)}
              <span className="truncate font-normal text-muted">— {ultima.diagnostico ?? ultima.motivo}</span>
            </summary>
            <div className="space-y-2 border-t border-line/60 px-4 py-3 text-[13px]">
              <p>
                <span className="label">Motivo</span> {ultima.motivo}
              </p>
              {ultima.diagnostico && (
                <p>
                  <span className="label">Diagnóstico</span> {ultima.codigoCie10 ? `${ultima.codigoCie10} · ` : ""}
                  {ultima.diagnostico}
                </p>
              )}
              {ultima.tratamiento && (
                <p className="whitespace-pre-line">
                  <span className="label">Plan</span> {ultima.tratamiento}
                </p>
              )}
              {ultima.receta && (
                <p className="whitespace-pre-line">
                  <span className="label">Fórmula</span> {ultima.receta}
                </p>
              )}
              {ultima.control && (
                <p>
                  <span className="label">Control indicado</span> {ultima.control}
                </p>
              )}
            </div>
          </details>
        )}
      </div>

      <ConsultaForm pacienteId={p.id} turnoId={t?.id} motivoInicial={t?.motivo ?? undefined} antecedentes={p.antecedentes} profesional={u.nombre} ia={ia} />
    </div>
  );
}

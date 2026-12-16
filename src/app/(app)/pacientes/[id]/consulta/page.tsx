import { forbidden, notFound } from "next/navigation";
import { accesoHC, auditar } from "@/lib/hc";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { getPaciente, getTurno, listProfesionales } from "@/lib/queries";
import { crearConsulta } from "@/lib/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nueva consulta" };

export default async function NuevaConsultaPage({ params, searchParams }: PageProps<"/pacientes/[id]/consulta">) {
  const u = await requerir("consultar");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const turnoId = typeof sp.turno === "string" ? Number(sp.turno) : undefined;
  const [data, pros, turno] = await Promise.all([getPaciente(Number(id)), listProfesionales({ soloActivos: true }), turnoId ? getTurno(turnoId) : null]);
  if (!data) notFound();
  if (!(await accesoHC(u, data.paciente.id)).ok) {
    await auditar(u, "acceso_denegado", { pacienteId: data.paciente.id, detalle: "Intentó registrar una consulta sin ser tratante" });
    forbidden();
  }
  const p = data.paciente;
  const t = turno && turno.pacienteId === p.id ? turno : null;
  const yo = pros.find(({ p: pr }) => pr.id === u.profesionalId);

  return (
    <div className="max-w-4xl">
      <PageHeader title="Nueva consulta" subtitle={`${p.nombres} ${p.apellidos} · ${p.tipoDocumento} ${p.documento}`} />
      {p.alergias && <p className="mb-6 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">⚠ Alergias: {p.alergias}</p>}

      <ActionForm action={crearConsulta} className="space-y-6">
        <input type="hidden" name="pacienteId" value={p.id} />
        {t && <input type="hidden" name="turnoId" value={t.id} />}

        <fieldset className="card grid gap-4 p-6 sm:grid-cols-2">
          <legend className="section-title mb-2">Encabezado</legend>
          <Field label="Profesional que atiende" hint="Al guardar queda firmada: ya no se puede editar, sólo enmendar.">
            <input className="input" value={yo ? `${yo.p.nombre} — ${yo.especialidad}` : u.nombre} readOnly />
          </Field>
          <Field label="Motivo de consulta *">
            <input name="motivo" className="input" defaultValue={t?.motivo ?? ""} required />
          </Field>
        </fieldset>

        <fieldset className="card p-6">
          <legend className="section-title mb-4">Signos vitales</legend>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="PA sistólica (mmHg)">
              <input name="presionSistolica" type="number" inputMode="numeric" className="input" placeholder="120" />
            </Field>
            <Field label="PA diastólica (mmHg)">
              <input name="presionDiastolica" type="number" inputMode="numeric" className="input" placeholder="80" />
            </Field>
            <Field label="Frec. cardíaca (lpm)">
              <input name="frecuenciaCardiaca" type="number" inputMode="numeric" className="input" placeholder="72" />
            </Field>
            <Field label="Temperatura (°C)">
              <input name="temperatura" type="number" step="0.1" inputMode="decimal" className="input" placeholder="36.6" />
            </Field>
            <Field label="Saturación O₂ (%)">
              <input name="saturacion" type="number" inputMode="numeric" className="input" placeholder="98" />
            </Field>
            <Field label="Peso (kg)">
              <input name="peso" type="number" step="0.1" inputMode="decimal" className="input" placeholder="70" />
            </Field>
            <Field label="Talla (cm)">
              <input name="talla" type="number" inputMode="numeric" className="input" placeholder="170" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="card space-y-4 p-6">
          <legend className="section-title mb-2">Evolución (formato SOAP)</legend>
          <Field label="S — Subjetivo: anamnesis, lo que refiere el paciente">
            <textarea name="anamnesis" className="input" />
          </Field>
          <Field label="O — Objetivo: examen físico">
            <textarea name="examenFisico" className="input" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <Field label="A — Código CIE-10" hint="Ej. I10, J06.9">
              <input name="codigoCie10" className="input uppercase" pattern="[A-Za-z][0-9]{2}(\.[0-9]{1,2})?" />
            </Field>
            <Field label="A — Diagnóstico">
              <input name="diagnostico" className="input" />
            </Field>
          </div>
          <Field label="P — Plan: tratamiento e indicaciones">
            <textarea name="tratamiento" className="input" />
          </Field>
          <Field label="Receta / fórmula médica">
            <textarea name="receta" className="input" placeholder="Medicamento — dosis — frecuencia — duración" />
          </Field>
        </fieldset>

        <div className="flex justify-end">
          <SubmitButton>Guardar consulta</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

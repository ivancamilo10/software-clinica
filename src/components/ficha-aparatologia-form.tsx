"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { guardarFichaAparatologia } from "@/lib/hc-actions";
import { imc } from "@/lib/hc-plantilla";
import {
  ANTECEDENTES_FAMILIARES_APARATOLOGIA,
  ANTECEDENTES_PERSONALES_APARATOLOGIA,
  HABITOS_APARATOLOGIA,
  type FichaAparatologiaDatos,
} from "@/lib/ficha-aparatologia";

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-4 p-4 sm:p-6">
      <h2 className="section-title">{titulo}</h2>
      {children}
    </section>
  );
}

function Area({ label, name, datos }: { label: string; name: keyof FichaAparatologiaDatos; datos: FichaAparatologiaDatos }) {
  return (
    <Field label={label}>
      <textarea name={name} className="input h-auto min-h-20 py-3" defaultValue={datos[name] ?? ""} maxLength={3000} />
    </Field>
  );
}

export function FichaAparatologiaForm({
  pacienteId,
  identificacion,
  datos,
  editable,
  mostrarPreguntasMujer,
  actualizado,
  actualizo,
}: {
  pacienteId: number;
  identificacion: { label: string; valor: string }[];
  datos: FichaAparatologiaDatos;
  editable: boolean;
  mostrarPreguntasMujer: boolean;
  actualizado: string | null;
  actualizo: string | null;
}) {
  const [peso, setPeso] = useState(datos.peso ?? "");
  const [estatura, setEstatura] = useState(datos.estatura ?? "");
  const masa = imc(Number(peso) || undefined, Number(estatura) || undefined);

  return (
    <ActionForm action={guardarFichaAparatologia} exito="Ficha guardada." className="space-y-5">
      <input type="hidden" name="pacienteId" value={pacienteId} />

      <section className="card space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="section-title">Datos del paciente</h2>
            <p className="mt-1 text-sm text-muted">Se cargan de su ficha para mantener una sola fuente de información.</p>
          </div>
          {editable && <Link href={`/pacientes/${pacienteId}/editar`} className="btn-ghost">Editar datos personales</Link>}
        </div>
        <dl className="grid min-w-0 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {identificacion.map(({ label, valor }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="mt-0.5 break-words text-sm font-semibold">{valor}</dd>
            </div>
          ))}
        </dl>
        {actualizado && (
          <p className="border-t border-line pt-3 text-xs text-muted">
            Última actualización: {actualizado}{actualizo ? ` · ${actualizo}` : ""}
          </p>
        )}
      </section>

      {!editable && <p className="rounded-xl bg-well px-4 py-3 text-sm text-muted">Tienes acceso de solo lectura a esta ficha.</p>}

      <fieldset disabled={!editable} className="space-y-5">
        <Grupo titulo="Tratamiento">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Area label="Tratamiento que compró (confirmar con recepción)" name="tratamientoComprado" datos={datos} />
            <Area label="Zonas a tratar" name="zonasATratar" datos={datos} />
            <Area label="Problema estético que le preocupa" name="problemaEstetico" datos={datos} />
            <Area label="Tratamientos estéticos o quirúrgicos realizados anteriormente" name="tratamientosPrevios" datos={datos} />
          </div>
        </Grupo>

        <Grupo titulo="Antecedentes familiares">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ANTECEDENTES_FAMILIARES_APARATOLOGIA.map(([label, name]) => (
              <Area key={name} label={label} name={name} datos={datos} />
            ))}
          </div>
        </Grupo>

        <Grupo titulo="Antecedentes personales">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ANTECEDENTES_PERSONALES_APARATOLOGIA.map(([label, name]) => (
              <Area key={name} label={label} name={name} datos={datos} />
            ))}
          </div>
        </Grupo>

        {mostrarPreguntasMujer && (
          <Grupo titulo="Preguntas para mujeres">
            <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Fecha de última menstruación">
                <input type="date" name="fechaUltimaMenstruacion" className="input" defaultValue={datos.fechaUltimaMenstruacion ?? ""} />
              </Field>
              <Field label="Menopausia">
                <select name="menopausia" className="input" defaultValue={datos.menopausia ?? ""}>
                  <option value="">Sin especificar</option>
                  <option value="si">Sí</option>
                  <option value="no">No</option>
                </select>
              </Field>
              <Area label="¿Toma anticonceptivos?" name="anticonceptivos" datos={datos} />
              <Field label="¿Está embarazada?">
                <select name="embarazada" className="input" defaultValue={datos.embarazada ?? ""}>
                  <option value="">Sin especificar</option>
                  <option value="si">Sí</option>
                  <option value="no">No</option>
                </select>
              </Field>
            </div>
          </Grupo>
        )}

        <Grupo titulo="Hábitos y datos de interés">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {HABITOS_APARATOLOGIA.map(([label, name]) => (
              <Area key={name} label={label} name={name} datos={datos} />
            ))}
          </div>
        </Grupo>

        <Grupo titulo="Valoración física">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Peso (kg)">
              <input type="number" name="peso" min={0.1} max={400} step="0.1" inputMode="decimal" className="input" value={peso} onChange={(e) => setPeso(e.target.value)} />
            </Field>
            <Field label="Estatura (cm)">
              <input type="number" name="estatura" min={30} max={250} step="1" inputMode="numeric" className="input" value={estatura} onChange={(e) => setEstatura(e.target.value)} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="label">IMC</span>
              <output className="input flex min-h-11 items-center" aria-live="polite">
                {masa ? `${masa.valor.toFixed(1)} · ${masa.categoria}` : "Se calcula al ingresar peso y estatura"}
              </output>
            </div>
          </div>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Area label="Otras observaciones de peso y masa" name="observacionesFisicas" datos={datos} />
            <Area label="Objetivos que desea alcanzar con el tratamiento" name="objetivosTratamiento" datos={datos} />
          </div>
        </Grupo>
      </fieldset>

      {editable && (
        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 flex justify-end rounded-lg bg-card p-3 shadow-[var(--shadow-float)] sm:bottom-4">
          <SubmitButton>Guardar ficha</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}

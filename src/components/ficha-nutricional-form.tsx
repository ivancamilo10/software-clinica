"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { guardarFichaNutricional } from "@/lib/hc-actions";
import { imc } from "@/lib/hc-plantilla";
import { OBJETIVOS_NUTRICIONALES, type FichaNutricionalDatos } from "@/lib/ficha-nutricional";

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-4 p-4 sm:p-6">
      <h2 className="section-title">{titulo}</h2>
      {children}
    </section>
  );
}

function Area({ label, name, value }: { label: string; name: string; value?: string }) {
  return (
    <Field label={label}>
      <textarea name={name} className="input h-auto min-h-20 py-3" defaultValue={value ?? ""} maxLength={5000} />
    </Field>
  );
}

export function FichaNutricionalForm({
  pacienteId,
  datos,
  editable,
  actualizado,
  actualizo,
}: {
  pacienteId: number;
  datos: FichaNutricionalDatos;
  editable: boolean;
  actualizado: string | null;
  actualizo: string | null;
}) {
  const [pesoKg, setPesoKg] = useState(datos.pesoKg ?? "");
  const [tallaM, setTallaM] = useState(datos.tallaM ?? "");
  const [objetivos, setObjetivos] = useState<string[]>(datos.objetivos);
  const resultadoImc = imc(Number(pesoKg) || undefined, (Number(tallaM) * 100) || undefined);
  const plan = [
    { label: "Lunes", name: "planLunes", value: datos.planLunes },
    { label: "Martes", name: "planMartes", value: datos.planMartes },
    { label: "Miércoles", name: "planMiercoles", value: datos.planMiercoles },
    { label: "Jueves", name: "planJueves", value: datos.planJueves },
    { label: "Viernes", name: "planViernes", value: datos.planViernes },
    { label: "Sábado", name: "planSabado", value: datos.planSabado },
    { label: "Domingo", name: "planDomingo", value: datos.planDomingo },
  ];

  return (
    <ActionForm action={guardarFichaNutricional} exito="Ficha nutricional guardada." className="space-y-5">
      <input type="hidden" name="pacienteId" value={pacienteId} />

      <section className="card space-y-2 p-4 sm:p-6">
        <h2 className="section-title">Ficha nutricional</h2>
        <p className="text-sm text-muted">Una ficha editable por paciente. Los cambios actualizan este registro.</p>
        {actualizado && (
          <p className="border-t border-line pt-3 text-xs text-muted">
            Última actualización: {actualizado}{actualizo ? ` · ${actualizo}` : ""}
          </p>
        )}
      </section>

      {!editable && <p className="rounded-xl bg-well px-4 py-3 text-sm text-muted">Tienes acceso de solo lectura a esta ficha.</p>}

      <fieldset disabled={!editable} className="space-y-5">
        <Grupo titulo="Consulta y objetivos">
          <Area label="Motivo de consulta" name="motivoConsulta" value={datos.motivoConsulta} />
          <fieldset className="space-y-2">
            <legend className="label">Objetivo</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {OBJETIVOS_NUTRICIONALES.map(({ value, label }) => (
                <label key={value} className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm">
                  <input
                    type="checkbox"
                    name="objetivos"
                    value={value}
                    checked={objetivos.includes(value)}
                    onChange={(e) => setObjetivos((actuales) => e.target.checked ? [...actuales, value] : actuales.filter((x) => x !== value))}
                    className="size-4 accent-[var(--color-brand)]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {objetivos.includes("otros") && (
            <Area label="Especificar otro objetivo" name="objetivoOtros" value={datos.objetivoOtros} />
          )}
        </Grupo>

        <Grupo titulo="Antropometría">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Peso (kg)">
              <input name="pesoKg" type="number" min={0.1} max={400} step="0.1" inputMode="decimal" className="input" value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} />
            </Field>
            <Field label="Talla (m)">
              <input name="tallaM" type="number" min={0.3} max={2.5} step="0.01" inputMode="decimal" className="input" value={tallaM} onChange={(e) => setTallaM(e.target.value)} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="label">IMC</span>
              <output className="input flex min-h-11 items-center" aria-live="polite">
                {resultadoImc ? `${resultadoImc.valor.toFixed(1)} · ${resultadoImc.categoria}` : "Se calcula al ingresar peso y talla"}
              </output>
            </div>
            <Field label="Peso habitual (kg)">
              <input name="pesoHabitual" type="number" min={0.1} max={400} step="0.1" inputMode="decimal" className="input" defaultValue={datos.pesoHabitual ?? ""} />
            </Field>
            <Field label="Peso ideal (kg)">
              <input name="pesoIdeal" type="number" min={0.1} max={400} step="0.1" inputMode="decimal" className="input" defaultValue={datos.pesoIdeal ?? ""} />
            </Field>
          </div>
        </Grupo>

        <Grupo titulo="Diagnóstico y objetivo nutricional">
          <div className="grid gap-4 sm:grid-cols-2">
            <Area label="Diagnóstico nutricional" name="diagnosticoNutricional" value={datos.diagnosticoNutricional} />
            <Area label="Objetivo nutricional" name="objetivoNutricional" value={datos.objetivoNutricional} />
          </div>
        </Grupo>

        <Grupo titulo="Plan nutricional">
          <div className="space-y-4">
            {plan.map((dia) => <Area key={dia.name} {...dia} />)}
          </div>
        </Grupo>

        <Grupo titulo="Recomendaciones">
          <div className="space-y-4">
            <Area label="Recomendaciones generales" name="recomendacionesGenerales" value={datos.recomendacionesGenerales} />
            <Area label="Recomendaciones específicas" name="recomendacionesEspecificas" value={datos.recomendacionesEspecificas} />
            <Area label="Recomendaciones de snacks saludables" name="recomendacionesSnacks" value={datos.recomendacionesSnacks} />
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

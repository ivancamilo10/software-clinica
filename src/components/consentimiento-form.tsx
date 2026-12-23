"use client";

import { useState } from "react";
import { firmarConsentimiento, firmarPorEnlace } from "@/lib/consentimientos-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { FirmaPad } from "@/components/firma-pad";
import { renderizarTexto, type VariablesTexto } from "@/lib/consentimiento-texto";

type Props = {
  /** Desde el enlace personal del paciente: el token reemplaza a la sesión y se verifica el documento. */
  token?: string;
  pacienteId?: number;
  plantillaId?: number;
  turnoId?: number;
  procedimientoInicial?: string | null;
  texto: string;
  esProcedimiento: boolean;
  variables: Omit<VariablesTexto, "procedimiento">;
};

export function ConsentimientoForm({ token, pacienteId, plantillaId, turnoId, procedimientoInicial, texto, esProcedimiento, variables }: Props) {
  const [procedimiento, setProcedimiento] = useState(procedimientoInicial ?? "");
  const [relacion, setRelacion] = useState<"paciente" | "representante">("paciente");

  return (
    <ActionForm action={token ? firmarPorEnlace : firmarConsentimiento} className="space-y-6">
      {token ? (
        <input type="hidden" name="token" value={token} />
      ) : (
        <>
          <input type="hidden" name="pacienteId" value={pacienteId} />
          <input type="hidden" name="plantillaId" value={plantillaId} />
          {turnoId && <input type="hidden" name="turnoId" value={turnoId} />}
        </>
      )}

      {esProcedimiento && !token && (
        <label className="flex flex-col gap-1.5">
          <span className="label">Procedimiento *</span>
          <input name="procedimiento" className="input" value={procedimiento} onChange={(e) => setProcedimiento(e.target.value)} maxLength={200} required placeholder="Ej. Infiltración de rodilla" />
        </label>
      )}

      <section className="space-y-2">
        <h2 className="section-title">Texto que se firma</h2>
        <div className="card max-h-80 overflow-y-auto whitespace-pre-line p-5 text-[14px] leading-relaxed">{renderizarTexto(texto, { ...variables, procedimiento })}</div>
      </section>

      <fieldset className="card space-y-4 p-5">
        <legend className="section-title mb-1">Decisión</legend>
        <div className="flex flex-wrap gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-well px-4 py-2.5 text-sm font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand">
            <input type="radio" name="decision" value="acepta" required defaultChecked /> Acepta
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-well px-4 py-2.5 text-sm font-semibold has-[:checked]:bg-rose-50 has-[:checked]:text-danger">
            <input type="radio" name="decision" value="rechaza" /> No acepta (disentimiento)
          </label>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="section-title mb-1">Quién firma</legend>
        <div className="flex flex-wrap gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-well px-4 py-2.5 text-sm font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand">
            <input type="radio" name="relacion" value="paciente" checked={relacion === "paciente"} onChange={() => setRelacion("paciente")} /> El paciente
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-well px-4 py-2.5 text-sm font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand">
            <input type="radio" name="relacion" value="representante" checked={relacion === "representante"} onChange={() => setRelacion("representante")} /> Un representante
            (menor de edad o paciente que no puede decidir)
          </label>
        </div>
        {relacion === "representante" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5 sm:col-span-3">
              <span className="label">Nombre completo del representante *</span>
              <input name="firmanteNombre" className="input" required minLength={3} maxLength={120} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="label">Documento *</span>
              <input name="firmanteDocumento" className="input" required minLength={4} maxLength={30} />
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="label">Parentesco o calidad *</span>
              <input name="parentesco" className="input" required maxLength={60} placeholder="Madre, padre, tutor legal…" />
            </label>
          </div>
        )}
      </fieldset>

      <section className="space-y-2">
        <h2 className="section-title">Firma</h2>
        <FirmaPad />
      </section>

      <label className="flex items-start gap-3 text-sm font-medium">
        <input type="checkbox" name="lectura" required className="mt-1" />
        {token ? "Leí el texto completo, lo entendí y sé que puedo resolver mis dudas con el profesional antes del procedimiento." : "Se leyó el texto completo al firmante (o lo leyó él mismo) y se resolvieron sus dudas antes de firmar."}
      </label>

      {token && (
        <label className="flex max-w-xs flex-col gap-1.5">
          <span className="label">Últimos 4 dígitos del documento del paciente</span>
          <input name="verificacion" className="input" required minLength={4} maxLength={4} inputMode="numeric" autoComplete="off" />
          <span className="text-[13px] text-muted">Así confirmamos que el enlace llegó a la persona correcta.</span>
        </label>
      )}

      <div className="flex justify-end">
        <SubmitButton>Firmar y guardar</SubmitButton>
      </div>
    </ActionForm>
  );
}

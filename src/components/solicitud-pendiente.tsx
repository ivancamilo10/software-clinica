"use client";

import { useState } from "react";
import { anularSolicitud, reenviarPdfConsentimiento, solicitarFirma } from "@/lib/consentimientos-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

/** Consentimiento que el paciente aún no firma: copiar el enlace, reenviarlo o anularlo. */
export function SolicitudPendiente(p: { id: number; token: string; titulo: string; pacienteId: number; plantillaId: number; turnoId: number | null; procedimiento: string | null; enviado: string | null; vence: string }) {
  const [copiado, setCopiado] = useState(false);
  const mini = "cursor-pointer text-[13px] font-semibold text-brand hover:underline";
  return (
    <div className="rounded-lg bg-amber-50 p-3">
      <p className="text-sm font-semibold">Falta firmar: {p.titulo}</p>
      <p className="text-[13px] text-muted">
        {p.enviado ? `Enlace enviado el ${p.enviado}` : "Enlace creado, sin enviar"}; vence el {p.vence}.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          className={mini}
          onClick={async () => {
            await navigator.clipboard.writeText(`${location.origin}/firmar/${p.token}`);
            setCopiado(true);
          }}
        >
          {copiado ? "Enlace copiado" : "Copiar enlace"}
        </button>
        <ActionForm action={solicitarFirma} exito="Enviado.">
          <input type="hidden" name="pacienteId" value={p.pacienteId} />
          <input type="hidden" name="plantillaId" value={p.plantillaId} />
          {p.turnoId && <input type="hidden" name="turnoId" value={p.turnoId} />}
          {p.procedimiento && <input type="hidden" name="procedimiento" value={p.procedimiento} />}
          <button className={mini}>Enviar por WhatsApp</button>
        </ActionForm>
        <form action={anularSolicitud}>
          <input type="hidden" name="id" value={p.id} />
          <button className="cursor-pointer text-[13px] font-semibold text-muted hover:text-danger">Anular</button>
        </form>
      </div>
    </div>
  );
}

export function EnviarConsentimiento({ id }: { id: number }) {
  return (
    <ActionForm action={reenviarPdfConsentimiento} exito="PDF enviado por WhatsApp.">
      <input type="hidden" name="id" value={id} />
      <SubmitButton>Enviar por WhatsApp</SubmitButton>
    </ActionForm>
  );
}

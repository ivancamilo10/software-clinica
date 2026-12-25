import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtFecha, fmtFechaHora } from "@/lib/fechas";
import { resumenCambio, type Modo } from "@/lib/foto-medida";
import type { Medicion } from "@/lib/mediciones";
import { anularMedicion } from "@/lib/mediciones-actions";

/** Comparaciones que el profesional guardó. Lo anulado sigue a la vista, con su motivo. */
export function MedicionesLista({ mediciones, conZona, anular }: { mediciones: Medicion[]; conZona?: boolean; anular?: boolean }) {
  return (
    <ul className="divide-y divide-line text-sm">
      {mediciones.map((m) => (
        <li key={m.id} className="break-inside-avoid space-y-1 py-3">
          <p className={`font-semibold ${m.anuladaEn ? "text-muted line-through" : ""}`}>
            {conZona && `${m.zona ?? "Sin zona"}. `}
            {resumenCambio(m.cambio, m.modo as Modo)}
          </p>
          <p className="text-muted">
            Fotos del {fmtFecha(m.fechaAntes)} y del {fmtFecha(m.fechaDespues)}. Se distingue en el {Math.round(m.areaAntes)} % de la zona marcada antes y en el {Math.round(m.areaDespues)} % después.
          </p>
          {m.avisos.length > 0 && <p className="text-muted">{m.avisos.join(" ")}</p>}
          {m.nota && <p className="whitespace-pre-line">{m.nota}</p>}
          <p className="text-muted">
            {m.autor}, {fmtFechaHora(m.fecha)}
          </p>
          {m.anuladaEn ? (
            <p className="font-medium text-danger">
              Anulada por {m.anuladaPor}. Motivo: {m.motivoAnulacion}
            </p>
          ) : (
            anular && (
              <details className="print:hidden">
                <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-brand">Anular</summary>
                <ActionForm action={anularMedicion} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={m.id} />
                  <label className="flex min-w-56 flex-1 flex-col gap-1">
                    <span className="label">Motivo</span>
                    <input name="motivo" className="input" required minLength={5} maxLength={300} />
                  </label>
                  <SubmitButton>Anular esta comparación</SubmitButton>
                </ActionForm>
              </details>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

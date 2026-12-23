import Link from "next/link";
import { Camera } from "@/components/iconos";
import { ComparadorFotos } from "@/components/comparador-fotos";
import { FotosImpresas } from "@/components/fotos-impresas";
import { SubmitButton } from "@/components/ui/action-form";
import type { fotosDeConsentimiento } from "@/lib/consentimiento-fotos";
import { elegirZonasConsentimiento } from "@/lib/consentimientos-actions";
import { fmtFecha } from "@/lib/fechas";
import { claveZona } from "@/lib/zonas-foto";

type Datos = NonNullable<Awaited<ReturnType<typeof fotosDeConsentimiento>>>;

/** Fotos de antes y después junto al consentimiento firmado. Van aparte del texto: el documento firmado no cambia. */
export function AnexoFotos({ consentimiento: c, fotos, edita }: { consentimiento: { id: number; pacienteId: number; tipo: string }; fotos: Datos; edita: boolean }) {
  const lados = (l: { id: number; fecha: Date }[]) => l.map((f) => ({ src: `/api/fotos/${f.id}`, etiqueta: fmtFecha(f.fecha) }));
  return (
    <section className={`space-y-5 border-t border-line pt-5 ${fotos.grupos.length ? "" : "print:hidden"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Antes y después</h2>
          <p className="text-[13px] text-muted">Anexo fotográfico. No forma parte del texto firmado.</p>
        </div>
        <Link href={fotos.autorizado ? `/fotos?paciente=${c.pacienteId}` : `/pacientes/${c.pacienteId}/consentimiento?tipo=imagenes`} className="btn-ghost print:hidden">
          <Camera size={18} /> {fotos.autorizado ? "Tomar foto" : "Autorizar fotos"}
        </Link>
      </div>

      {!fotos.autorizado && <p className="rounded-lg bg-well px-4 py-3 text-sm">El paciente no tiene vigente la autorización del registro fotográfico, así que aquí no se muestran fotos.</p>}

      {edita && fotos.zonas.length > 1 && (
        <form action={elegirZonasConsentimiento} className="space-y-3 rounded-xl bg-well p-4 print:hidden">
          <input type="hidden" name="consentimientoId" value={c.id} />
          <fieldset>
            <legend className="font-semibold">¿Qué zona se trató en este procedimiento?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {fotos.zonas.map((z) => (
                <label key={z} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-white px-3.5 text-[15px] font-medium has-checked:bg-brand-50 has-checked:text-brand">
                  <input type="checkbox" name="zona" value={z} defaultChecked={fotos.elegidas.includes(claveZona(z))} /> {z}
                </label>
              ))}
            </div>
          </fieldset>
          <SubmitButton>Mostrar estas fotos</SubmitButton>
        </form>
      )}

      {fotos.autorizado && !fotos.grupos.length && !(fotos.zonas.length > 1 && !fotos.elegidas.length) && (
        <p className="rounded-lg bg-well px-4 py-3 text-sm">Aún no hay fotos. Toma la de antes ahora: aparecerá aquí, y la de después se suma sola en el control.</p>
      )}

      {fotos.grupos.map((g) => (
        <div key={g.zona} className="space-y-3">
          {g.antes.length && g.despues.length ? (
            <div className="card space-y-3 p-4 print:hidden">
              <h3 className="font-semibold">{g.zona}</h3>
              <ComparadorFotos zona={g.zona} antes={lados(g.antes)} despues={lados(g.despues)} />
            </div>
          ) : null}
          <FotosImpresas zona={g.zona} antes={g.antes[0] ?? null} despues={g.despues[0] ?? null} className={g.antes.length && g.despues.length ? "hidden print:block" : ""} />
        </div>
      ))}
    </section>
  );
}

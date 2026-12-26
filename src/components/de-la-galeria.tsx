"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, X } from "@/components/iconos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { agregarAVitrina } from "@/lib/vitrina-actions";
import type { CandidatoVitrina } from "@/lib/vitrina";

/** Antes y después de las galerías, listos para la vitrina. Va cerrado: aquí sí salen nombres y esta pantalla se muestra en consulta. */
export function DeLaGaleria({ candidatos }: { candidatos: (CandidatoVitrina & { tiempo: string })[] }) {
  const [abierto, setAbierto] = useState(false);
  if (!candidatos.length) return null;
  return (
    <section className="mb-6" aria-label="Agregar de la galería">
      <button type="button" className="btn-ghost" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        {abierto ? <X size={16} /> : <Plus size={16} />} {abierto ? "Cerrar" : `Agregar de la galería (${candidatos.length})`}
      </button>
      {abierto && (
        <ul className="card mt-4 divide-y divide-line px-5">
          {candidatos.map((c) => (
            <li key={`${c.antes.id}-${c.despues.id}`} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
              <div className="grid w-40 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-lg">
                {[c.antes.id, c.despues.id].map((f) => (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión
                  <img key={f} src={`/api/fotos/${f}?m=1`} alt="" loading="lazy" className="aspect-[4/5] size-full object-cover" />
                ))}
              </div>
              <div className="min-w-52 flex-1">
                <p className="font-semibold">{c.paciente}</p>
                <p className="text-sm text-muted">
                  {c.zona}, {c.tiempo.toLowerCase()} entre las dos fotos
                </p>
              </div>
              {c.autorizado ? (
                <ActionForm action={agregarAVitrina} className="w-full sm:w-auto">
                  <input type="hidden" name="pacienteId" value={c.pacienteId} />
                  <input type="hidden" name="antesId" value={c.antes.id} />
                  <input type="hidden" name="despuesId" value={c.despues.id} />
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="block min-w-52 flex-1">
                      <span className="label">Título (sin el nombre)</span>
                      <input name="titulo" className="input" defaultValue={c.zona} maxLength={80} required />
                    </label>
                    <SubmitButton>Agregar</SubmitButton>
                  </div>
                </ActionForm>
              ) : (
                <div className="text-sm">
                  <p className="text-muted">Falta que autorice mostrar sus fotos.</p>
                  <Link href={`/pacientes/${c.pacienteId}/consentimiento?tipo=difusion`} className="font-semibold text-brand hover:underline">
                    Pedir la autorización
                  </Link>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

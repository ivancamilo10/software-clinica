import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getEncuestaPorToken } from "@/lib/encuestas";
import { responderEncuesta } from "@/lib/encuestas-actions";
import { getConfig } from "@/lib/configuracion";
import { esEnlaceGoogle } from "@/lib/despues-cita-reglas";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

export const metadata: Metadata = { title: "¿Cómo te fue?", robots: { index: false } };

/** Encuesta pública de satisfacción: se abre con el enlace secreto que recibe el paciente. */
export default async function EncuestaPage({ params }: PageProps<"/encuesta/[token]">) {
  const { token } = await params;
  const x = await getEncuestaPorToken(token);
  if (!x) notFound();
  const { google } = await getConfig("opinion");

  return (
    <div className="min-h-dvh bg-frame px-5 py-10">
      <div className="mx-auto max-w-xl space-y-6">
        <header className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo estático */}
          <img src="/logo.png" alt="" className="mx-auto mb-3 h-16 w-auto" />
          <h1 className="text-2xl font-bold tracking-tight">¿Cómo fue tu atención?</h1>
          <p className="text-sm text-muted">Dra. Angélica Gnecco{x.profesional ? ` · ${x.profesional}` : ""}</p>
        </header>

        {x.e.respondidaEn ? (
          <div className="card space-y-4 p-6 text-center">
            <p className="text-lg font-semibold">Gracias por tu opinión. Nos ayuda a mejorar cada día.</p>
            {/* Se le ofrece a todo el que responde, sin importar su puntaje: Google no permite pedir reseñas sólo a los satisfechos. */}
            {esEnlaceGoogle(google) && (
              <>
                <p className="text-sm text-muted">Si quieres, cuéntale también a otras personas. La reseña es pública: no hace falta que digas qué te hiciste.</p>
                <a href={google} target="_blank" rel="noopener noreferrer" className="btn-primary mx-auto w-fit">
                  Escribir una reseña en Google
                </a>
              </>
            )}
          </div>
        ) : (
          <ActionForm action={responderEncuesta} className="card space-y-5 p-6">
            <input type="hidden" name="token" value={token} />
            <fieldset className="space-y-2">
              <legend className="label">Tu satisfacción (1 a 5)</legend>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="flex-1 cursor-pointer">
                    <input type="radio" name="puntaje" value={n} className="peer sr-only" required />
                    <span className="grid h-12 place-items-center rounded-xl bg-well text-lg font-bold peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2">{n}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block space-y-1.5">
              <span className="label">¿Qué tan probable es que nos recomiendes? (0 a 10)</span>
              <select name="recomendaria" className="input" defaultValue="">
                <option value="">Prefiero no responder</option>
                {Array.from({ length: 11 }, (_, i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="label">Comentarios (opcional)</span>
              <textarea name="comentario" rows={3} maxLength={1000} className="input h-auto py-3" />
            </label>
            <p className="text-[11px] text-muted">No escribas datos de tu salud: este formulario es sólo para opinar sobre el servicio.</p>
            <SubmitButton>Enviar opinión</SubmitButton>
          </ActionForm>
        )}
      </div>
    </div>
  );
}

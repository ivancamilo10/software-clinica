import type { Metadata } from "next";
import { Power } from "@/components/iconos";
import Link from "next/link";
import { BuscadorPaciente } from "@/components/buscador-paciente";
import { requerir } from "@/lib/auth";
import { pacienteDePrueba } from "@/lib/prueba";
import { listPlantillas } from "@/lib/consentimientos";
import { TIPOS_CONSENTIMIENTO, nombreTipo } from "@/lib/consentimiento-texto";
import { alternarPlantilla, firmarConPaciente, guardarPlantilla } from "@/lib/consentimientos-actions";
import { Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

export const metadata: Metadata = { title: "Consentimientos" };

function Formulario({ p }: { p?: Awaited<ReturnType<typeof listPlantillas>>[number] }) {
  return (
    <ActionForm action={guardarPlantilla} className="space-y-4">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
        <Field label="Tipo">
          <select name="tipo" className="input" defaultValue={p?.tipo ?? "atencion"}>
            {TIPOS_CONSENTIMIENTO.map((t) => (
              <option key={t.v} value={t.v}>
                {t.l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nombre del documento">
          <input name="nombre" className="input" defaultValue={p?.nombre} required minLength={4} maxLength={120} />
        </Field>
      </div>
      <Field label="Texto" hint="Variables: {{paciente}}, {{documento}}, {{clinica}}, {{procedimiento}}, {{profesional}} y {{fecha}}. Al cambiar el texto sube la versión; lo ya firmado no se altera.">
        <textarea name="texto" className="input min-h-64 font-mono text-[13px]" defaultValue={p?.texto} required minLength={40} />
      </Field>
      <SubmitButton>{p ? "Guardar cambios" : "Crear consentimiento"}</SubmitButton>
    </ActionForm>
  );
}

export default async function ConsentimientosPage({ searchParams }: PageProps<"/consentimientos">) {
  await requerir("plantillas");
  const [{ ok }, plantillas, prueba] = await Promise.all([searchParams, listPlantillas(), pacienteDePrueba()]);

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader title="Consentimientos" subtitle="Los textos que los pacientes firman en pantalla. Cada firma guarda una copia exacta del texto que se firmó." />
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
        Los textos iniciales son borradores. Hágalos revisar por el asesor jurídico de la institución antes de usarlos con pacientes.
      </p>
      {ok && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">Cambios guardados.</p>}

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="section-title">Firmar con un paciente</h2>
          <p className="mt-1 text-sm text-muted">Busca al paciente, elige el texto y pásale la pantalla para que firme. También puedes enviárselo por WhatsApp.</p>
        </div>
        <ActionForm action={firmarConPaciente} className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <BuscadorPaciente required />
          </div>
          <SubmitButton>Elegir consentimiento</SubmitButton>
        </ActionForm>
        {prueba && (
          <p className="text-sm text-muted">
            ¿Quieres practicar?{" "}
            <Link href={`/pacientes/${prueba.id}/consentimiento`} className="font-semibold text-brand hover:underline">
              Ábrelo con el paciente de ejemplo
            </Link>
          </p>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="section-title">Textos</h2>
        {plantillas.map((p) => (
          <details key={p.id} className={`card ${p.activa ? "" : "opacity-60"}`}>
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{p.nombre}</span>
                <span className="block text-xs text-muted">
                  {nombreTipo(p.tipo)} · versión {p.version}
                  {!p.activa && " · desactivado"}
                </span>
              </span>
              <span className="text-xs font-semibold text-brand">Editar</span>
            </summary>
            <div className="space-y-4 border-t border-line/60 p-4">
              <Formulario p={p} />
              <form action={alternarPlantilla}>
                <input type="hidden" name="id" value={p.id} />
                <button className="btn-ghost text-xs">
                  <Power size={13} /> {p.activa ? "Desactivar (deja de ofrecerse)" : "Activar"}
                </button>
              </form>
            </div>
          </details>
        ))}
      </section>

      <Desplegable titulo="Nuevo consentimiento">
        <Formulario />
      </Desplegable>
    </div>
  );
}

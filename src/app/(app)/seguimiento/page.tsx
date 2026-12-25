import type { Metadata } from "next";
import Link from "next/link";
import { ContactarSeguimiento } from "@/components/seguimiento-boton";
import { Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { requerir } from "@/lib/auth";
import { fmtFecha, hoyISO } from "@/lib/fechas";
import { accesoHC } from "@/lib/hc";
import { puede } from "@/lib/permisos";
import { getContactosRecientes, getEsperandoRespuesta, getPorContactar, getPorRevisar, mensajeSeguimiento, type Contacto } from "@/lib/seguimiento";
import { anotarRespuesta, cerrarRevision } from "@/lib/seguimiento-actions";
import { RESPUESTAS, type Respuesta } from "@/lib/seguimiento-reglas";
import { normalizarCelular } from "@/lib/telefono";

export const metadata: Metadata = { title: "Seguimiento" };

/** Días de calendario desde la cita. */
const hace = (fecha: string) => {
  const n = Math.round((Date.parse(hoyISO()) - Date.parse(hoyISO(new Date(fecha)))) / 86_400_000);
  return n === 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`;
};

export default async function SeguimientoPage() {
  const u = await requerir("tareas");
  const [tocan, esperan, revisar, recientes] = await Promise.all([getPorContactar(), getEsperandoRespuesta(), getPorRevisar(), getContactosRecientes()]);
  // Lo cierra quien atiende a ese paciente.
  const puedeCerrar = new Set(puede(u.rol, "clinico") ? (await Promise.all(revisar.map(async (c) => ((await accesoHC(u, c.pacienteId)).ok ? c.id : 0)))) : []);

  const persona = (c: Pick<Contacto, "pacienteId" | "paciente" | "servicio" | "fecha">, extra?: React.ReactNode) => (
    <div className="min-w-0 flex-1 basis-60">
      <Link href={`/pacientes/${c.pacienteId}`} className="font-semibold hover:text-brand">
        {c.paciente}
      </Link>
      <p className="text-sm text-muted">
        {c.servicio ?? "Su cita"}, {hace(c.fecha)} ({fmtFecha(new Date(c.fecha))})
      </p>
      {extra}
    </div>
  );
  const seccion = (titulo: string, n: number, texto: string, vacio: string, hijos: React.ReactNode) => (
    <section className="space-y-3">
      <div>
        <h2 className="section-title">
          {titulo} ({n})
        </h2>
        <p className="text-sm text-muted">{texto}</p>
      </div>
      {n ? (
        <ul className="card divide-y divide-line px-5">{hijos}</ul>
      ) : (
        <div className="card">
          <Empty>{vacio}</Empty>
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Seguimiento" subtitle="Cómo sigue cada paciente después de su procedimiento, sin que nadie tenga que acordarse." />

      {revisar.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title text-danger">Para la doctora ({revisar.length})</h2>
          <ul className="space-y-3">
            {revisar.map((c) => (
              <li key={c.id} className="card space-y-3 border-l-4 border-l-danger p-5">
                {persona(c, <p className="mt-2 whitespace-pre-line">{c.nota}</p>)}
                {puedeCerrar.has(c.id) && (
                  <ActionForm action={cerrarRevision} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="id" value={c.id} />
                    <div className="min-w-64 flex-1">
                      <Field label="Qué se hizo">
                        <input name="revision" className="input" required minLength={5} maxLength={500} placeholder="Ej. la llamé, viene hoy a las 4" />
                      </Field>
                    </div>
                    <SubmitButton>Marcar como atendido</SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {seccion(
        "Escribirles hoy",
        tocan.length,
        "Les toca según los días definidos para cada servicio.",
        "Nadie por contactar hoy.",
        tocan.map((c) => {
          const celular = normalizarCelular(c.telefono);
          return (
            <li key={`${c.turnoId}-${c.dia}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
              {persona(c)}
              <div className="flex flex-wrap items-center gap-2">
                {!celular && <span className="text-sm text-muted">Sin celular</span>}
                {celular && (
                  <ContactarSeguimiento turnoId={c.turnoId} dia={c.dia} href={`tel:+${celular}`} principal={!c.canal}>
                    Llamar
                  </ContactarSeguimiento>
                )}
                {celular && c.canal && (
                  <ContactarSeguimiento turnoId={c.turnoId} dia={c.dia} href={`https://wa.me/${celular}?text=${encodeURIComponent(mensajeSeguimiento(c.paciente))}`} principal>
                    Escribirle
                  </ContactarSeguimiento>
                )}
              </div>
            </li>
          );
        }),
      )}

      {seccion(
        "Falta su respuesta",
        esperan.length,
        "Cuando contesten, anota cómo siguen. Lo que preocupe le llega a la doctora.",
        "Nadie pendiente de responder.",
        esperan.map((c) => (
          <li key={c.id} className="space-y-3 py-4">
            {persona(c)}
            <ActionForm action={anotarRespuesta} className="space-y-3">
              <input type="hidden" name="id" value={c.id} />
              <fieldset>
                <legend className="sr-only">Qué contestó {c.paciente}</legend>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(RESPUESTAS) as Respuesta[]).map((k) => (
                    <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-well px-3.5 text-sm font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand">
                      <input type="radio" name="respuesta" value={k} required /> {RESPUESTAS[k].l}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-64 flex-1">
                  <Field label="Qué contó">
                    <input name="nota" className="input" maxLength={500} />
                  </Field>
                </div>
                <SubmitButton>Guardar</SubmitButton>
              </div>
            </ActionForm>
          </li>
        )),
      )}

      {recientes.length > 0 &&
        seccion(
          "Últimos 30 días",
          recientes.length,
          "Lo que ya se respondió.",
          "",
          recientes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              {persona(
                c,
                <>
                  {c.nota && <p className="mt-1 text-sm">{c.nota}</p>}
                  {c.revision && (
                    <p className="mt-1 text-sm">
                      {c.revisadoPor}: {c.revision}
                    </p>
                  )}
                </>,
              )}
              <span className={`pill ${RESPUESTAS[c.estado as Respuesta].tono}`}>{RESPUESTAS[c.estado as Respuesta].l}</span>
            </li>
          )),
        )}

      <p className="text-sm text-muted">
        Se incluyen los servicios que piden consentimiento, al día siguiente y a los 7 días.
        {puede(u.rol, "salas") && (
          <>
            {" "}
            Puedes cambiar los días o quitarlo en{" "}
            <Link href="/salas" className="font-semibold text-brand hover:underline">
              Salas y servicios
            </Link>
            .
          </>
        )}
      </p>
    </div>
  );
}

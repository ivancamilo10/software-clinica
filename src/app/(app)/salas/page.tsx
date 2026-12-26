import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { listSalas, serviciosConSalas } from "@/lib/salas";
import { listPlantillas } from "@/lib/consentimientos";
import { alternarSala, configurarServicio, guardarSala } from "@/lib/salas-actions";
import { Empty, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { Editar } from "@/components/ui/crud";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";

export const metadata: Metadata = { title: "Salas y servicios" };

function FormSala({ s }: { s?: { id: number; nombre: string; descripcion: string | null } }) {
  return (
    <ActionForm action={guardarSala} limpiar={!s} className="space-y-3">
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Nombre">
        <input name="nombre" className="input" defaultValue={s?.nombre} placeholder="Ej. Cabina láser" required maxLength={80} />
      </Field>
      <Field label="Descripción (opcional)">
        <input name="descripcion" className="input" defaultValue={s?.descripcion ?? ""} placeholder="Equipos que tiene" maxLength={200} />
      </Field>
      <SubmitButton>{s ? "Guardar" : "Crear sala"}</SubmitButton>
    </ActionForm>
  );
}

export default async function SalasPage() {
  await requerir("salas");
  const sede = await requerirSede();
  const [salas, servicios, plantillas] = await Promise.all([listSalas(sede.id, false), serviciosConSalas(), listPlantillas({ soloActivas: true })]);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <PageHeader title="Salas y servicios" subtitle="Cuánto dura cada servicio, dónde se hace, qué consentimiento exige y qué se le dice al paciente." />
        <h2 className="section-title mb-3">Servicios y procedimientos</h2>
        <div className="space-y-2">
          {servicios.length === 0 && <Empty>Aún no hay servicios. Créalos con su precio en Convenios y tarifas: puedes pegar la lista completa.</Empty>}
          {servicios.map((s) => {
            const nombres = salas.filter((x) => s.salaIds.includes(x.s.id)).map((x) => x.s.nombre);
            const plantilla = plantillas.find((p) => p.id === s.plantillaConsentimientoId);
            return (
              <details key={s.id} className={`card ${s.activo ? "" : "opacity-60"}`}>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4">
                  <span className="min-w-56 flex-1">
                    <span className="block font-semibold">{s.nombre}</span>
                    <span className="block text-[13px] text-muted">
                      {[s.duracion ? `${s.duracion} min` : "Duración del profesional", nombres.length ? nombres.join(", ") : "Cualquier sala", plantilla ? `Exige: ${plantilla.nombre}` : "Sin consentimiento asociado"].join("; ")}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-brand">Configurar</span>
                </summary>
                <ActionForm action={configurarServicio} exito="Servicio actualizado." className="space-y-4 border-t border-line p-5">
                  <input type="hidden" name="id" value={s.id} />
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Duración (min)" hint="Vacía: la del profesional.">
                      <input name="duracion" type="number" min={10} max={240} step={5} className="input" defaultValue={s.duracion ?? ""} />
                    </Field>
                    <Field label="Consentimiento que exige">
                      <select name="plantillaConsentimientoId" className="input" defaultValue={s.plantillaConsentimientoId ?? ""}>
                        <option value="">Ninguno</option>
                        {plantillas.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="IVA" hint="Salud: excluido. Estética: consúltalo con tu contador.">
                      <select name="ivaPorcentaje" className="input" defaultValue={s.ivaPorcentaje}>
                        <option value={0}>Excluido</option>
                        <option value={5}>5 %</option>
                        <option value={19}>19 %</option>
                      </select>
                    </Field>
                  </div>
                  {salas.length > 0 && (
                    <fieldset>
                      <legend className="label mb-1.5">Salas donde se puede hacer (ninguna marcada: todas)</legend>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {salas.map((x) => (
                          <label key={x.s.id} className="inline-flex items-center gap-2 text-sm">
                            <input type="checkbox" name="salaIds" value={x.s.id} defaultChecked={s.salaIds.includes(x.s.id)} className="size-4" /> {x.s.nombre}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <Field label="Preparación antes de la cita" hint="El asistente la envía al confirmar la reserva.">
                    <textarea name="preparacion" className="input" defaultValue={s.preparacion ?? ""} maxLength={1500} placeholder="Ej. No te expongas al sol la semana anterior." />
                  </Field>
                  <Field label="Cuidados después de la atención" hint="Se envían por WhatsApp al firmar la consulta.">
                    <textarea name="indicaciones" className="input" defaultValue={s.indicaciones ?? ""} maxLength={3000} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Preguntarle cómo sigue" hint="Sale en «Seguimiento» el día que toca.">
                      <select name="seguimiento" className="input" defaultValue={s.seguimientoDias == null ? "automatico" : s.seguimientoDias ? "dias" : "no"}>
                        <option value="automatico">Automático: al día siguiente y a los 7, si pide consentimiento</option>
                        <option value="dias">En los días que yo escriba</option>
                        <option value="no">No hace falta</option>
                      </select>
                    </Field>
                    <Field label="Días después de la cita" hint="Sólo si elegiste escribirlos.">
                      <input name="seguimientoDias" className="input" defaultValue={s.seguimientoDias ?? ""} maxLength={40} placeholder="Ej. 1, 7, 30" />
                    </Field>
                    <Field label="Invitarlo a volver a los (días)" hint="Se le escribe una semana antes. Por ejemplo, 120 son cuatro meses. Vacío: no se le escribe.">
                      <input name="volverDias" type="number" min={14} max={730} className="input" defaultValue={s.volverDias ?? ""} />
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" name="agendableWhatsapp" defaultChecked={s.agendableWhatsapp} className="size-4" /> Se puede agendar por WhatsApp
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" name="precioPublico" defaultChecked={s.precioPublico} className="size-4" /> El asistente puede informar el precio
                    </label>
                  </div>
                  <SubmitButton>Guardar servicio</SubmitButton>
                </ActionForm>
              </details>
            );
          })}
        </div>
      </div>

      <aside className="space-y-4 xl:pt-2">
        <h2 className="section-title">Salas de {sede.nombre}</h2>
        <div className="card divide-y divide-line px-4">
          {salas.length === 0 && <p className="py-4 text-sm text-muted">Sin salas, la agenda sólo cuida los cruces por profesional. Crea la primera para cuidar también el espacio.</p>}
          {salas.map(({ s }) => (
            <div key={s.id} className={`py-3 ${s.activa ? "" : "opacity-60"}`}>
              <p className="font-semibold">{s.nombre}</p>
              {s.descripcion && <p className="text-[13px] text-muted">{s.descripcion}</p>}
              <div className="mt-2 flex gap-2">
                <Editar titulo={`Editar ${s.nombre}`} ancho="w-72">
                  <FormSala s={s} />
                </Editar>
                <form action={alternarSala}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="btn-accion">{s.activa ? "Desactivar" : "Activar"}</button>
                </form>
              </div>
            </div>
          ))}
        </div>
        <Desplegable titulo="Nueva sala">
          <div className="card p-4">
            <FormSala />
          </div>
        </Desplegable>
      </aside>
    </div>
  );
}

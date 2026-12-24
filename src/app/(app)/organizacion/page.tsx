import type { Metadata } from "next";
import { Building2, MapPin, Phone, Stethoscope } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { getOrganizacion } from "@/lib/queries";
import { alternarEspecialidad, alternarSede, crearEspecialidad, crearSede, guardarOrganizacion } from "@/lib/org-actions";
import { Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Editar, Eliminar } from "@/components/ui/crud";
import { editarEspecialidad, editarSede, eliminarEspecialidad, eliminarSede } from "@/lib/crud-actions";

export const metadata: Metadata = { title: "Organización y sedes" };

const MENSAJES: Record<string, string> = { org: "Datos de la organización guardados.", sede: "Sede creada.", esp: "Especialidad creada." };

export default async function OrganizacionPage({ searchParams }: PageProps<"/organizacion">) {
  await requerir("organizacion");
  const { ok } = await searchParams;
  const { org, sedes, especialidades } = await getOrganizacion();
  const mensaje = typeof ok === "string" ? MENSAJES[ok] : undefined;
  const activas = sedes.filter(({ s }) => s.activa).length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Organización y sedes"
        subtitle="La empresa, sus clínicas (sedes) y el catálogo de especialidades. Pacientes y profesionales se comparten entre sedes; turnos y caja son de cada sede."
      />
      {mensaje && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensaje}</p>}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Sedes */}
        <section className="min-w-0 space-y-4">
          <h2 className="section-title">Sedes</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {sedes.map(({ s, profesionales, turnosProximos }) => (
              <article key={s.id} className={`card p-5 ${s.activa ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  <span className="icon-tile" data-tone="brand">
                    <Building2 size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{s.nombre}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                      <MapPin size={12} /> {s.direccion ?? "Sin dirección"}
                    </p>
                    {s.telefono && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <Phone size={12} /> {s.telefono}
                      </p>
                    )}
                  </div>
                  {!s.activa && <span className="pill bg-well text-xs text-muted">Inactiva</span>}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                  <div className="well py-2">
                    <p className="text-base font-bold">{profesionales}</p>
                    <p className="text-[10px] text-muted">profesionales</p>
                  </div>
                  <div className="well py-2">
                    <p className="text-base font-bold">{turnosProximos}</p>
                    <p className="text-[10px] text-muted">turnos próximos</p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Editar titulo={`Editar · ${s.nombre}`}>
                    <ActionForm action={editarSede} className="space-y-3">
                      <input type="hidden" name="id" value={s.id} />
                      <Field label="Nombre">
                        <input name="nombre" className="input" defaultValue={s.nombre} required />
                      </Field>
                      <Field label="Dirección">
                        <input name="direccion" className="input" defaultValue={s.direccion ?? ""} />
                      </Field>
                      <Field label="Teléfono">
                        <input name="telefono" className="input" defaultValue={s.telefono ?? ""} />
                      </Field>
                      <SubmitButton>Guardar cambios</SubmitButton>
                    </ActionForm>
                  </Editar>
                  {sedes.length > 1 && <Eliminar action={eliminarSede} id={s.id} nombre={s.nombre} />}
                  {(!s.activa || activas > 1) && (
                    <form action={alternarSede} className="ml-auto">
                      <input type="hidden" name="id" value={s.id} />
                      <button className="btn-accion">{s.activa ? "Desactivar" : "Activar"}</button>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </div>

          <h2 className="section-title pt-4">Especialidades</h2>
          <div className="card divide-y divide-line/60 p-2">
            {especialidades.map(({ e, profesionales }) => (
              <div key={e.id} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${e.activa ? "" : "opacity-55"}`}>
                <Stethoscope size={14} className="text-brand" />
                <span className="text-sm font-medium">{e.nombre}</span>
                <span className="text-xs text-muted">· {profesionales} profesional(es)</span>
                <div className="ml-auto flex items-center gap-2">
                  <Editar titulo="Editar especialidad">
                    <ActionForm action={editarEspecialidad} className="space-y-3">
                      <input type="hidden" name="id" value={e.id} />
                      <Field label="Nombre">
                        <input name="nombre" className="input" defaultValue={e.nombre} required />
                      </Field>
                      <SubmitButton>Guardar</SubmitButton>
                    </ActionForm>
                  </Editar>
                  <Eliminar action={eliminarEspecialidad} id={e.id} nombre={`la especialidad ${e.nombre}`} />
                  <form action={alternarEspecialidad}>
                    <input type="hidden" name="id" value={e.id} />
                    <button className="btn-accion">{e.activa ? "Desactivar" : "Activar"}</button>
                  </form>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted">Una especialidad inactiva no aparece al crear profesionales; los que ya la tienen la conservan.</p>
        </section>

        {/* Formularios */}
        <aside className="space-y-6">
          <div>
            <h2 className="section-title mb-4">Datos de la organización</h2>
            <ActionForm action={guardarOrganizacion} className="card space-y-4 p-5">
              <Field label="Nombre *">
                <input name="nombre" className="input" defaultValue={org?.nombre ?? ""} required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="NIT">
                  <input name="nit" className="input" defaultValue={org?.nit ?? ""} />
                </Field>
                <Field label="Código de prestador (REPS)" hint="12 dígitos, con la sede. Va en los RIPS y en la factura de salud.">
                  <input name="codigoPrestador" className="input" defaultValue={org?.codigoPrestador ?? ""} maxLength={20} />
                </Field>
                <Field label="Teléfono">
                  <input name="telefono" className="input" defaultValue={org?.telefono ?? ""} />
                </Field>
              </div>
              <Field label="Correo">
                <input name="email" type="email" className="input" defaultValue={org?.email ?? ""} />
              </Field>
              <Field label="Dirección principal">
                <input name="direccion" className="input" defaultValue={org?.direccion ?? ""} />
              </Field>
              <SubmitButton>Guardar</SubmitButton>
            </ActionForm>
          </div>

          <Desplegable titulo="Nueva sede">
            <ActionForm action={crearSede} className="card space-y-4 p-5">
              <Field label="Nombre *">
                <input name="nombre" className="input" placeholder="Sede Norte" required />
              </Field>
              <Field label="Dirección">
                <input name="direccion" className="input" placeholder="Calle 123 # 45-67" />
              </Field>
              <Field label="Teléfono">
                <input name="telefono" className="input" />
              </Field>
              <SubmitButton>Crear sede</SubmitButton>
            </ActionForm>
          </Desplegable>

          <Desplegable titulo="Nueva especialidad">
            <ActionForm action={crearEspecialidad} className="card space-y-4 p-5">
              <Field label="Nombre *">
                <input name="nombre" className="input" placeholder="Dermatología" required />
              </Field>
              <SubmitButton>Agregar</SubmitButton>
            </ActionForm>
          </Desplegable>
        </aside>
      </div>
    </div>
  );
}

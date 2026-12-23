import Link from "next/link";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { Building2, CalendarDays } from "@/components/iconos";
import { listEspecialidades, listProfesionales, listSedes } from "@/lib/queries";
import { actualizarSedesProfesional, alternarProfesional, crearProfesional } from "@/lib/actions";
import { Avatar, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { SedesCheckboxes } from "@/components/sedes-checkboxes";
import { FirmaProfesional } from "@/components/firma-profesional";
import { Editar, Eliminar } from "@/components/ui/crud";
import { editarProfesional, eliminarProfesional } from "@/lib/crud-actions";

export const metadata: Metadata = { title: "Profesionales" };

export default async function ProfesionalesPage({ searchParams }: PageProps<"/profesionales">) {
  await requerir("profesionales");
  const sp = await searchParams;
  const verInactivos = sp.inactivos === "1";
  const [todos, sedes, especialidades] = await Promise.all([listProfesionales(), listSedes(), listEspecialidades()]);
  const inactivos = todos.filter((x) => !x.p.activo).length;
  const lista = verInactivos ? todos : todos.filter((x) => x.p.activo);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <PageHeader title="Profesionales" subtitle="Médicos y especialistas de la organización, y las sedes donde atiende cada uno." />
        {inactivos > 0 && (
          <p className="mb-4 text-sm text-muted">
            {verInactivos ? (
              <Link href="/profesionales" className="font-semibold text-brand">Ocultar inactivos</Link>
            ) : (
              <Link href="/profesionales?inactivos=1" className="font-semibold text-brand">{`Ver inactivos (${inactivos})`}</Link>
            )}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {lista.map(({ p, especialidad, sedeIds, sedesNombres, atendidos30, proximos }) => (
            <article key={p.id} className={`card p-4 ${p.activo ? "" : "opacity-60"}`}>
              <div className="flex items-center gap-3">
                <Avatar name={p.nombre} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold">{p.nombre}</h3>
                  <p className="text-xs text-muted">
                    {especialidad} · {p.registro ? `registro ${p.registro}` : <b className="text-danger">falta el registro profesional</b>}
                  </p>
                </div>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-brand">
                <Building2 size={13} /> {sedesNombres ?? "Sin sede asignada"}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Metric v={atendidos30} l="atendidos 30 d" />
                <Metric v={proximos} l="próximos" />
                <Metric v={`${p.duracionTurno}′`} l="por turno" />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Editar titulo={`Editar · ${p.nombre}`}>
                  <ActionForm action={editarProfesional} className="space-y-3">
                    <input type="hidden" name="id" value={p.id} />
                    <Field label="Nombre completo">
                      <input name="nombre" className="input" defaultValue={p.nombre} required />
                    </Field>
                    <Field label="Especialidad">
                      <select name="especialidadId" className="input" defaultValue={p.especialidadId} required>
                        {especialidades.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.nombre}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Registro">
                        <input name="registro" className="input" defaultValue={p.registro ?? ""} required minLength={3} />
                      </Field>
                      <Field label="Teléfono">
                        <input name="telefono" className="input" defaultValue={p.telefono ?? ""} />
                      </Field>
                    </div>
                    <Field label="Correo">
                      <input name="email" type="email" className="input" defaultValue={p.email ?? ""} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Turno (min)">
                        <input name="duracionTurno" type="number" min={10} max={120} className="input" defaultValue={p.duracionTurno} required />
                      </Field>
                      <Field label="Sobreturnos/día">
                        <input name="maxSobreturnos" type="number" min={0} max={10} className="input" defaultValue={p.maxSobreturnos} required />
                      </Field>
                    </div>
                    <SubmitButton>Guardar cambios</SubmitButton>
                  </ActionForm>
                </Editar>
                <Editar titulo={`Firma · ${p.nombre}`} etiqueta={p.firma ? "Firma" : "Cargar firma"} ancho="w-96">
                  <FirmaProfesional profesionalId={p.id} actual={p.firma} />
                </Editar>
                <Eliminar action={eliminarProfesional} id={p.id} nombre={p.nombre} />
                <Link href={`/agenda?profesional=${p.id}`} className="btn-accion">
                  <CalendarDays size={13} /> Agenda
                </Link>
                <div className="ml-auto flex items-center gap-3">
                  <details className="relative">
                    <summary className="cursor-pointer list-none text-xs font-semibold text-muted hover:text-brand [&::-webkit-details-marker]:hidden">
                      Sedes
                    </summary>
                    <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl bg-card p-4 shadow-[var(--shadow-float)]">
                      <ActionForm action={actualizarSedesProfesional} className="space-y-3">
                        <input type="hidden" name="id" value={p.id} />
                        <p className="label">¿Dónde atiende?</p>
                        <SedesCheckboxes sedes={sedes} marcadas={sedeIds} />
                        <SubmitButton>Guardar sedes</SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                  <form action={alternarProfesional}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="text-xs font-semibold text-muted hover:text-brand">{p.activo ? "Desactivar" : "Activar"}</button>
                  </form>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <Desplegable titulo="Nuevo profesional">
        <ActionForm action={crearProfesional} className="card space-y-4 p-5">
          <Field label="Nombre completo *">
            <input name="nombre" className="input" placeholder="Dra. Ana Pérez" required />
          </Field>
          <Field label="Especialidad *" hint="El catálogo se administra en Organización y sedes.">
            <select name="especialidadId" className="input" required defaultValue="">
              <option value="">Selecciona…</option>
              {especialidades.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sedes donde atiende *">
            <SedesCheckboxes sedes={sedes} marcadas={sedes.length === 1 ? [sedes[0].id] : []} />
          </Field>
          <Field label="Registro médico o tarjeta profesional *" hint="Aparece en cada consulta firmada.">
            <input name="registro" className="input" required minLength={3} />
          </Field>
          <Field label="Correo">
            <input name="email" type="email" className="input" />
          </Field>
          <Field label="Duración del turno (min)">
            <input name="duracionTurno" type="number" min={10} max={120} defaultValue={30} className="input" />
          </Field>
          <SubmitButton>Agregar</SubmitButton>
        </ActionForm>
      </Desplegable>
    </div>
  );
}

function Metric({ v, l }: { v: React.ReactNode; l: string }) {
  return (
    <div className="well py-2">
      <p className="text-base font-bold">{v}</p>
      <p className="text-[10px] text-muted">{l}</p>
    </div>
  );
}

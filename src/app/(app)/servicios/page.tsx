import type { Metadata } from "next";
import { connection } from "next/server";
import { CargarServicios } from "@/components/cargar-servicios";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Editar, Eliminar } from "@/components/ui/crud";
import { Empty, Field, LinkButton, PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { ajustarTarifas, alternarServicio, guardarTarifa } from "@/lib/convenios-actions";
import { editarServicio, eliminarServicio } from "@/lib/crud-actions";
import { listEspecialidades } from "@/lib/queries";
import { getTarifario } from "@/lib/tarifas";
import { fmtMoneda, hoyISO } from "@/lib/fechas";
import { modeloDelAyudante } from "@/lib/ayudante-modelo";

export const metadata: Metadata = { title: "Servicios y precios" };

const fmtDia = (ymd: string) =>
  new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));

export default async function ServiciosPage({ searchParams }: PageProps<"/servicios">) {
  await connection();
  await requerir("tarifas");
  const sp = await searchParams;
  const hoy = hoyISO();
  const [tarifario, especialidades] = await Promise.all([getTarifario(hoy), listEspecialidades()]);
  const mensaje = sp.ok === "servicios" || sp.ok === "servicio" ? "Servicios guardados con sus precios particulares." : sp.ok === "tarifa" ? "Precio guardado; los anteriores permanecen en el historial." : sp.ok === "ajuste" ? `Aumento aplicado a ${Number(sp.n) || 0} servicios.` : null;

  return (
    <div className="space-y-8">
      <PageHeader title="Servicios y precios" subtitle="Administra el catálogo y las tarifas particulares de la clínica; cada cambio conserva el precio histórico." action={<LinkButton href="/salas" variant="ghost">Salas y servicios</LinkButton>} />
      {mensaje && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensaje}</p>}

      <details className="card group" open>
        <summary className="cursor-pointer px-5 py-4 font-semibold text-brand">Agregar servicios desde una lista de precios</summary>
        <div className="border-t border-line p-4 sm:p-5"><CargarServicios ia={!!modeloDelAyudante()} /></div>
      </details>

      <section className="space-y-4">
        <h2 className="section-title">Catálogo particular</h2>
        <div className="card p-2">
          <div className="fila hidden grid-cols-[90px_1.5fr_1fr_1fr_auto] text-[11px] font-semibold uppercase text-faint md:grid">
            <span>Código</span><span>Servicio</span><span>Precio vigente</span><span>Próximo cambio</span><span />
          </div>
          {tarifario.map(({ s, especialidad, vigente, proxima }) => (
            <div key={s.id} className={`fila grid-cols-1 gap-3 md:grid-cols-[90px_1.5fr_1fr_1fr_auto] ${s.activo ? "" : "opacity-50"}`}>
              <span className="font-mono text-xs text-muted">{s.codigo}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{s.nombre}</span>
                <span className="block text-xs text-muted">{especialidad ?? "Todas las especialidades"}</span>
              </span>
              <span className="text-sm">
                {vigente ? <><b className="tabular-nums">{fmtMoneda(Number(vigente.precio))}</b><span className="block text-[11px] text-muted">desde {fmtDia(vigente.vigenteDesde)}</span></> : <span className="text-xs font-semibold text-danger">Sin precio</span>}
              </span>
              <span className="text-xs text-muted">{proxima ? `${fmtMoneda(Number(proxima.precio))} desde ${fmtDia(proxima.vigenteDesde)}` : "—"}</span>
              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                <Editar titulo={`Editar · ${s.codigo}`}>
                  <ActionForm action={editarServicio} className="space-y-3">
                    <input type="hidden" name="id" value={s.id} />
                    <Field label="Código"><input className="input" value={s.codigo} disabled /></Field>
                    <Field label="Nombre"><input name="nombre" className="input" defaultValue={s.nombre} required /></Field>
                    <Field label="Especialidad">
                      <select name="especialidadId" className="input" defaultValue={s.especialidadId ?? ""}>
                        <option value="">Todas las especialidades</option>
                        {especialidades.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                      </select>
                    </Field>
                    <SubmitButton>Guardar cambios</SubmitButton>
                  </ActionForm>
                </Editar>
                <Eliminar action={eliminarServicio} id={s.id} nombre={`${s.codigo} ${s.nombre}`} aviso="Ya usado en turnos o paquetes no se puede borrar; en ese caso, desactívalo." />
                <form action={alternarServicio}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="btn-accion">{s.activo ? "Desactivar" : "Activar"}</button>
                </form>
              </div>
              <ActionForm action={guardarTarifa} className="col-span-full grid gap-2 rounded-xl bg-well p-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <input type="hidden" name="servicioId" value={s.id} />
                <Field label="Nuevo precio particular (COP)">
                  <input name="precio" type="number" min={1000} step={100} className="input" required />
                </Field>
                <Field label="Vigente desde">
                  <input name="desde" type="date" className="input" defaultValue={hoy} required />
                </Field>
                <SubmitButton>Guardar precio</SubmitButton>
              </ActionForm>
            </div>
          ))}
          {tarifario.length === 0 && <Empty>Aún no hay servicios. Agrega una lista de precios para empezar.</Empty>}
        </div>
      </section>

      {tarifario.length > 0 && (
        <ActionForm action={ajustarTarifas} className="card grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="sm:col-span-full">
            <h2 className="font-semibold">Aumento general</h2>
            <p className="mt-1 text-sm text-muted">Programa un ajuste de precios para todos los servicios particulares activos.</p>
          </div>
          <Field label="Porcentaje">
            <input name="porcentaje" type="number" step={0.1} min={-50} max={100} className="input" placeholder="5.2" required />
          </Field>
          <Field label="Vigente desde">
            <input name="desde" type="date" className="input" defaultValue={`${Number(hoy.slice(0, 4)) + 1}-01-01`} required />
          </Field>
          <SubmitButton>Aplicar aumento</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

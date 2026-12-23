import type { Metadata } from "next";
import { connection } from "next/server";
import { CalendarOff, DoorClosed, Clock, PartyPopper, Plane, Trash2, Warehouse } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { listSalas } from "@/lib/salas";
import { getConfigDisponibilidad } from "@/lib/disponibilidad";
import { agregarHorario, cargarFestivos, crearBloqueo, eliminarBloqueo, eliminarHorario } from "@/lib/disponibilidad-actions";
import { Avatar, Empty, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { DIAS, DIAS_CORTOS, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Disponibilidad" };

/** Lunes primero, domingo al final (como se lee una agenda). */
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

const TIPOS = {
  feriado: { label: "Feriado", icon: PartyPopper, cls: "bg-rose-50 text-rose-700" },
  cierre_sede: { label: "Cierre de sede", icon: Warehouse, cls: "bg-amber-50 text-amber-700" },
  licencia: { label: "Licencia", icon: Plane, cls: "bg-violet-50 text-violet-700" },
  sala: { label: "Sala fuera de servicio", icon: DoorClosed, cls: "bg-well text-ink" },
} as const;

const fmtRango = (a: string, b: string) => {
  const f = (s: string) => new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s}T12:00:00Z`));
  return a === b ? f(a) : `${f(a)} → ${f(b)}`;
};

export default async function DisponibilidadPage({ searchParams }: PageProps<"/disponibilidad">) {
  await connection();
  await requerir("disponibilidad");
  const sede = await requerirSede();
  const sp = await searchParams;
  const [{ profesionales, bloqueos }, salas] = await Promise.all([getConfigDisponibilidad(sede.id), listSalas(sede.id)]);
  const anio = Number(hoyISO().slice(0, 4));

  const mensaje =
    typeof sp.citas === "string"
      ? `⚠ ${sp.citas}`
      : sp.ok === "quitado"
      ? "Horario quitado."
      : sp.ok === "horario"
      ? Number(sp.reemplazados) > 0
        ? "Horario guardado. Reemplazó los bloques que se cruzaban."
        : "Horario agregado."
      : sp.ok === "festivos"
        ? `Festivos cargados: ${sp.n ?? 0} nuevos.`
        : sp.ok === "bloqueo"
          ? Number(sp.afectados) > 0
            ? `Bloqueo creado. ⚠ Hay ${sp.afectados} turno(s) ya dados en esas fechas: reprográmalos o cancélalos desde la agenda.`
            : "Bloqueo creado. No había turnos dados en esas fechas."
          : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Horarios y bloqueos"
        subtitle={`Horarios de atención de cada profesional en ${sede.nombre}, y los días en que no se atiende. Los turnos sólo se pueden dar dentro de estos horarios.`}
      />
      {mensaje && (
        <p className={`rounded-xl px-4 py-3 text-sm font-medium ${String(mensaje).includes("⚠") ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}>
          {mensaje}
        </p>
      )}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Horarios por profesional */}
        <section className="min-w-0 space-y-5">
          <h2 className="section-title">Horarios semanales</h2>
          {profesionales.length === 0 && <Empty>No hay profesionales asignados a esta sede (Profesionales → Sedes).</Empty>}
          {profesionales.map((p) => (
            <article key={p.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={p.nombre} />
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{p.nombre}</h3>
                  <p className="text-xs text-muted">
                    Turnos de {p.duracion} min · hasta {p.maxSobreturnos} sobreturnos por día
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-7 gap-1.5">
                {ORDEN_DIAS.map((d) => {
                  const bloques = p.horarios.filter(({ h }) => h.diaSemana === d);
                  return (
                    <div key={d} className="well min-h-24 p-1.5">
                      <p className="mb-1.5 text-center text-[11px] font-semibold text-muted">{DIAS_CORTOS[d]}</p>
                      <div className="space-y-1">
                        {bloques.map(({ h, sede: nombreSede }) =>
                          h.sedeId === sede.id ? (
                            <form key={h.id} action={eliminarHorario} className="group relative">
                              <input type="hidden" name="id" value={h.id} />
                              <button
                                title="Quitar este bloque"
                                className="w-full rounded-md bg-brand px-1 py-1 text-center text-[10px] font-semibold leading-tight text-white transition hover:bg-danger"
                              >
                                {h.horaInicio}
                                <br />
                                {h.horaFin}
                              </button>
                            </form>
                          ) : (
                            <form key={h.id} action={eliminarHorario}>
                              <input type="hidden" name="id" value={h.id} />
                              <button
                                title={`Quitar este bloque de ${nombreSede}`}
                                className="w-full rounded-md bg-white px-1 py-1 text-center text-[10px] leading-tight text-faint transition hover:bg-danger hover:text-white"
                              >
                                {h.horaInicio}
                                <br />
                                {h.horaFin}
                                <span className="block truncate text-[9px]">{nombreSede}</span>
                              </button>
                            </form>
                          ),
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <details className="mt-4">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-brand [&::-webkit-details-marker]:hidden">
                  <Clock size={13} /> Agregar bloque de atención
                </summary>
                <ActionForm action={agregarHorario} className="mt-3 space-y-3">
                  <input type="hidden" name="profesionalId" value={p.id} />
                  <div className="flex flex-wrap gap-1.5">
                    {ORDEN_DIAS.map((d) => (
                      <label
                        key={d}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-well px-3 py-1.5 text-xs font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand"
                      >
                        <input type="checkbox" name="dias" value={d} defaultChecked={d >= 1 && d <= 5} className="accent-[var(--color-brand)]" />
                        {DIAS[d]}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Desde">
                      <input type="time" name="desde" defaultValue="08:00" step={300} className="input w-32" required />
                    </Field>
                    <Field label="Hasta">
                      <input type="time" name="hasta" defaultValue="12:00" step={300} className="input w-32" required />
                    </Field>
                    <SubmitButton>Agregar</SubmitButton>
                  </div>
                </ActionForm>
              </details>
            </article>
          ))}
          <p className="text-xs text-muted">
            Ciruela: horario en esta sede. Blanco: en otra sede. Clic en un bloque para quitarlo. Un horario nuevo reemplaza al que se cruce; si hay citas agendadas, no se puede cambiar.
          </p>
        </section>

        {/* Bloqueos */}
        <aside className="space-y-6">
          <div>
            <h2 className="section-title mb-4">Días sin atención</h2>
            <div className="card p-2">
              {bloqueos.length === 0 && <Empty>No hay bloqueos próximos.</Empty>}
              {bloqueos.map(({ b, profesional, sede: nombreSede, sala }) => {
                const T = TIPOS[b.tipo];
                return (
                  <div key={b.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${T.cls}`}>
                      <T.icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{b.motivo}</p>
                      <p className="text-[11px] text-muted">
                        {fmtRango(b.desde, b.hasta)} · {b.tipo === "licencia" ? profesional : b.tipo === "cierre_sede" ? nombreSede : b.tipo === "sala" ? sala : "Toda la organización"}
                        {b.horaDesde && `, de ${b.horaDesde} a ${b.horaHasta}`}
                      </p>
                    </div>
                    <form action={eliminarBloqueo}>
                      <input type="hidden" name="id" value={b.id} />
                      <button className="grid size-7 place-items-center rounded-lg text-faint hover:bg-well hover:text-danger" aria-label="Eliminar bloqueo">
                        <Trash2 size={14} />
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[anio, anio + 1].map((y) => (
                <form key={y} action={cargarFestivos}>
                  <input type="hidden" name="anio" value={y} />
                  <button className="btn-ghost h-9 text-xs">
                    <PartyPopper size={14} /> Cargar festivos de Colombia {y}
                  </button>
                </form>
              ))}
            </div>
          </div>

          <Desplegable titulo="Nuevo bloqueo">
            <ActionForm action={crearBloqueo} className="card space-y-4 p-5">
              <Field label="Tipo *" hint={`Cierre de sede aplica a ${sede.nombre}. Licencia: elige el profesional.`}>
                <select name="tipo" className="input" defaultValue="licencia">
                  {Object.entries(TIPOS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Desde *">
                  <input type="date" name="desde" defaultValue={hoyISO()} className="input" required />
                </Field>
                <Field label="Hasta *">
                  <input type="date" name="hasta" defaultValue={hoyISO()} className="input" required />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Hora de inicio" hint="Vacía: todo el día">
                  <input type="time" name="horaDesde" step={300} className="input" />
                </Field>
                <Field label="Hora de fin">
                  <input type="time" name="horaHasta" step={300} className="input" />
                </Field>
              </div>
              {salas.length > 0 && (
                <Field label="Sala (si el bloqueo es de una sala)">
                  <select name="salaId" className="input" defaultValue="">
                    <option value="">—</option>
                    {salas.map(({ s }) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Profesional (licencias)">
                <select name="profesionalId" className="input" defaultValue="">
                  <option value="">—</option>
                  {profesionales.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Motivo *">
                <input name="motivo" className="input" placeholder="Vacaciones, congreso, fumigación…" required />
              </Field>
              <SubmitButton>
                <CalendarOff size={15} /> Crear bloqueo
              </SubmitButton>
            </ActionForm>
          </Desplegable>
        </aside>
      </div>
    </div>
  );
}

import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { CalendarClock, Percent, ShieldCheck, Users } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { listEspecialidades } from "@/lib/queries";
import { getConvenios, getTarifario, repartir } from "@/lib/tarifas";
import {
  actualizarPlan,
  ajustarTarifas,
  alternarAseguradora,
  alternarServicio,
  crearAseguradora,
  crearPlan,
  crearServicio,
  guardarTarifa,
} from "@/lib/convenios-actions";
import { Empty, Field, PageHeader } from "@/components/ui";
import { Desplegable } from "@/components/ui/desplegable";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Editar, Eliminar } from "@/components/ui/crud";
import { editarAseguradora, editarServicio, eliminarAseguradora, eliminarPlan, eliminarServicio } from "@/lib/crud-actions";
import { fmtMoneda, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Convenios y tarifas" };

const TIPOS = { eps: "EPS", prepagada: "Prepagada", poliza: "Póliza", otro: "Otro convenio" } as const;
const MENSAJES: Record<string, string> = {
  aseguradora: "Aseguradora creada con un plan «General».",
  plan: "Plan guardado.",
  servicios: "Servicios agregados con su precio particular. Ya salen al dar una cita.",
  servicio: "Servicio agregado al nomenclador con su precio particular.",
  tarifa: "Precio guardado. El anterior queda en el historial hasta el día previo.",
};

const fmtDia = (ymd: string) =>
  new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));

export default async function ConveniosPage({ searchParams }: PageProps<"/convenios">) {
  await connection();
  await requerir("convenios");
  const sp = await searchParams;
  const hoy = hoyISO();
  const [{ aseguradoras, particulares }, especialidades] = await Promise.all([getConvenios(), listEspecialidades()]);
  const planes = aseguradoras.flatMap(({ a, planes }) => planes.map(({ p }) => ({ ...p, aseguradora: a.nombre })));
  const plan = planes.find((p) => String(p.id) === sp.plan) ?? null;
  const tarifario = await getTarifario(plan?.id ?? null, hoy);
  const particular = plan ? await getTarifario(null, hoy) : tarifario;

  const ok = typeof sp.ok === "string" ? sp.ok : undefined;
  const mensaje = ok === "ajuste" ? `Aumento aplicado a ${Number(sp.n) || 0} servicios.` : ok ? MENSAJES[ok] : undefined;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Convenios y tarifas"
        subtitle="Con quién trabaja la clínica (EPS, prepagadas, pólizas), cuánto paga el paciente en cada plan y el precio de cada servicio con su fecha de vigencia."
      />
      {mensaje && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensaje}</p>}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-8">
          {/* Aseguradoras y planes */}
          <section className="space-y-4">
            <h2 className="section-title">Aseguradoras y planes</h2>
            {aseguradoras.length === 0 && <Empty>Todavía no hay convenios. Crea la primera aseguradora.</Empty>}
            <div className="grid gap-4 lg:grid-cols-2">
              {aseguradoras.map(({ a, planes }) => (
                <article key={a.id} className={`card p-5 ${a.activa ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-3">
                    <span className="icon-tile" data-tone="brand">
                      <ShieldCheck size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold">{a.nombre}</h3>
                      <p className="mt-0.5 text-xs text-muted">
                        {TIPOS[a.tipo]}
                        {a.nit && ` · NIT ${a.nit}`}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Editar titulo={`Editar · ${a.nombre}`}>
                      <ActionForm action={editarAseguradora} className="space-y-3">
                        <input type="hidden" name="id" value={a.id} />
                        <Field label="Nombre">
                          <input name="nombre" className="input" defaultValue={a.nombre} required />
                        </Field>
                        <Field label="NIT">
                          <input name="nit" className="input" defaultValue={a.nit ?? ""} />
                        </Field>
                        <Field label="Tipo">
                          <select name="tipo" className="input" defaultValue={a.tipo}>
                            {Object.entries(TIPOS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <SubmitButton>Guardar cambios</SubmitButton>
                      </ActionForm>
                    </Editar>
                    <Eliminar action={eliminarAseguradora} id={a.id} nombre={a.nombre} aviso="También se borran sus planes y tarifas. No se puede deshacer." />
                    <form action={alternarAseguradora} className="ml-auto">
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn-accion">{a.activa ? "Desactivar" : "Activar"}</button>
                    </form>
                  </div>
                  <ul className="mt-4 space-y-2">
                    {planes.map(({ p, pacientes }) => (
                      <li key={p.id} className="well px-3 py-2">
                        <div className="flex items-center gap-2 text-sm">
                          <Link href={`/convenios?plan=${p.id}`} className="font-semibold hover:text-brand">
                            {p.nombre}
                          </Link>
                          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted">
                            <Users size={12} /> {pacientes}
                          </span>
                          {pacientes === 0 && <Eliminar action={eliminarPlan} id={p.id} nombre={`el plan ${p.nombre}`} aviso="También se borran sus tarifas. No se puede deshacer." />}
                        </div>
                        <details className="group">
                          <summary className="cursor-pointer list-none text-xs text-muted hover:text-brand">
                            Paciente paga: {Number(p.copagoFijo) > 0 ? fmtMoneda(Number(p.copagoFijo)) : "$0"} + {p.copagoPorcentaje} % ·{" "}
                            <span className="underline group-open:hidden">cambiar</span>
                          </summary>
                          <ActionForm action={actualizarPlan} className="mt-2 grid grid-cols-[1fr_90px_auto] items-end gap-2">
                            <input type="hidden" name="id" value={p.id} />
                            <Field label="Cuota fija (COP)">
                              <input name="copagoFijo" type="number" min={0} step={100} defaultValue={Number(p.copagoFijo)} className="input" />
                            </Field>
                            <Field label="Copago %">
                              <input name="copagoPorcentaje" type="number" min={0} max={100} defaultValue={p.copagoPorcentaje} className="input" />
                            </Field>
                            <button className="btn-primary h-11">Guardar</button>
                          </ActionForm>
                        </details>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <p className="text-xs text-muted">
              {particulares} pacientes son particulares (sin plan). Al cobrar, si el plan no tiene precio para un servicio, se cobra como particular.
            </p>
          </section>

          {/* Tarifario */}
          <section className="space-y-4">
            <h2 className="section-title">Tarifario</h2>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/convenios?plan=particular"
                className={`pill px-3.5 py-2 text-xs ${!plan ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}
              >
                Particular
              </Link>
              {planes.map((p) => (
                <Link
                  key={p.id}
                  href={`/convenios?plan=${p.id}`}
                  className={`pill px-3.5 py-2 text-xs ${plan?.id === p.id ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}
                >
                  {p.aseguradora} · {p.nombre}
                </Link>
              ))}
            </div>

            <div className="card p-2">
              <div className="fila hidden grid-cols-[90px_1.6fr_1fr_1fr_auto] text-[11px] font-semibold uppercase text-faint md:grid">
                <span>Código</span>
                <span>Servicio</span>
                <span>Precio vigente</span>
                <span>{plan ? "Paciente / EPS" : "Próximo cambio"}</span>
                <span />
              </div>
              {tarifario.map(({ s, especialidad, vigente, proxima }) => {
                const base = particular.find((x) => x.s.id === s.id)?.vigente;
                const parte = plan && vigente ? repartir(Number(vigente.precio), Number(plan.copagoFijo), plan.copagoPorcentaje) : null;
                return (
                  <div key={s.id} className={`fila grid-cols-[70px_1fr] md:grid-cols-[90px_1.6fr_1fr_1fr_auto] ${s.activo ? "" : "opacity-50"}`}>
                    <span className="font-mono text-xs text-muted">{s.codigo}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{s.nombre}</span>
                      <span className="block text-xs text-muted">{especialidad ?? "Todas las especialidades"}</span>
                    </span>
                    <span className="text-sm">
                      {vigente ? (
                        <>
                          <b className="tabular-nums">{fmtMoneda(Number(vigente.precio))}</b>
                          <span className="block text-[11px] text-muted">desde {fmtDia(vigente.vigenteDesde)}</span>
                        </>
                      ) : plan ? (
                        <span className="text-xs text-muted">No cubierto · particular {base ? fmtMoneda(Number(base.precio)) : "—"}</span>
                      ) : (
                        <span className="text-xs font-semibold text-danger">Sin precio</span>
                      )}
                    </span>
                    <span className="text-xs text-muted">
                      {parte ? (
                        <>
                          Paciente <b className="text-ink">{fmtMoneda(parte.paciente)}</b>
                          <span className="block">EPS {fmtMoneda(parte.aseguradora)}</span>
                        </>
                      ) : null}
                      {proxima && (
                        <span className="mt-0.5 flex items-center gap-1 font-medium text-brand">
                          <CalendarClock size={12} /> {fmtMoneda(Number(proxima.precio))} desde {fmtDia(proxima.vigenteDesde)}
                        </span>
                      )}
                    </span>
                    <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1 md:justify-end">
                      <Editar titulo={`Editar · ${s.codigo}`}>
                        <ActionForm action={editarServicio} className="space-y-3">
                          <input type="hidden" name="id" value={s.id} />
                          <Field label="Código CUPS" hint="No se cambia: ya figura en RIPS y facturas.">
                            <input className="input" value={s.codigo} disabled />
                          </Field>
                          <Field label="Nombre">
                            <input name="nombre" className="input" defaultValue={s.nombre} required />
                          </Field>
                          <Field label="Especialidad">
                            <select name="especialidadId" className="input" defaultValue={s.especialidadId ?? ""}>
                              <option value="">Todas las especialidades</option>
                              {especialidades.map((e) => (
                                <option key={e.id} value={e.id}>
                                  {e.nombre}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <SubmitButton>Guardar cambios</SubmitButton>
                        </ActionForm>
                      </Editar>
                      <Eliminar action={eliminarServicio} id={s.id} nombre={`${s.codigo} ${s.nombre}`} aviso="También se borran sus precios. No se puede deshacer." />
                      <form action={alternarServicio}>
                        <input type="hidden" name="id" value={s.id} />
                        <button className="btn-accion">{s.activo ? "Desactivar" : "Activar"}</button>
                      </form>
                    </div>
                  </div>
                );
              })}
              {tarifario.length === 0 && <Empty>Aún no hay servicios. Pega tu lista de precios en «Agregar servicios con IA» y se crean todos juntos.</Empty>}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <ActionForm action={guardarTarifa} className="card space-y-4 p-5">
                <h3 className="font-semibold">Precio de un servicio · {plan ? `${plan.aseguradora} ${plan.nombre}` : "Particular"}</h3>
                <input type="hidden" name="planId" value={plan?.id ?? ""} />
                <Field label="Servicio *">
                  <select name="servicioId" className="input" required defaultValue="">
                    <option value="">Selecciona…</option>
                    {tarifario
                      .filter(({ s }) => s.activo)
                      .map(({ s }) => (
                        <option key={s.id} value={s.id}>
                          {s.codigo} · {s.nombre}
                        </option>
                      ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Precio (COP) *">
                    <input name="precio" type="number" min={100} step={100} className="input" required />
                  </Field>
                  <Field label="Vigente desde *">
                    <input name="desde" type="date" className="input" defaultValue={hoy} required />
                  </Field>
                </div>
                <SubmitButton>Guardar precio</SubmitButton>
              </ActionForm>

              <ActionForm action={ajustarTarifas} className="card space-y-4 p-5">
                <h3 className="flex items-center gap-2 font-semibold">
                  <Percent size={16} /> Aumento general
                </h3>
                <p className="-mt-2 text-xs text-muted">
                  Sube todos los precios vigentes de {plan ? `${plan.aseguradora} ${plan.nombre}` : "la lista particular"} (p. ej. el ajuste de cada enero). Redondea a $100.
                </p>
                <input type="hidden" name="planId" value={plan?.id ?? ""} />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Porcentaje *">
                    <input name="porcentaje" type="number" step={0.1} min={-50} max={100} className="input" placeholder="5.2" required />
                  </Field>
                  <Field label="Desde *">
                    <input name="desde" type="date" className="input" defaultValue={`${Number(hoy.slice(0, 4)) + 1}-01-01`} required />
                  </Field>
                </div>
                <SubmitButton>Aplicar aumento</SubmitButton>
              </ActionForm>
            </div>
          </section>
        </div>

        {/* Altas */}
        <aside className="space-y-6">
          <Desplegable titulo="Nueva aseguradora">
            <ActionForm action={crearAseguradora} className="card space-y-4 p-5">
              <Field label="Nombre *">
                <input name="nombre" className="input" placeholder="Salud Total EPS" required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tipo">
                  <select name="tipo" className="input" defaultValue="eps">
                    {Object.entries(TIPOS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="NIT">
                  <input name="nit" className="input" />
                </Field>
              </div>
              <SubmitButton>Crear</SubmitButton>
            </ActionForm>
          </Desplegable>

          <Desplegable titulo="Nuevo plan">
            <ActionForm action={crearPlan} className="card space-y-4 p-5">
              <Field label="Aseguradora *">
                <select name="aseguradoraId" className="input" required defaultValue="">
                  <option value="">Selecciona…</option>
                  {aseguradoras.map(({ a }) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Nombre del plan *">
                <input name="nombre" className="input" placeholder="Contributivo categoría A" required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cuota fija (COP)" hint="Cuota moderadora">
                  <input name="copagoFijo" type="number" min={0} step={100} defaultValue={0} className="input" />
                </Field>
                <Field label="Copago %" hint="Del precio">
                  <input name="copagoPorcentaje" type="number" min={0} max={100} defaultValue={0} className="input" />
                </Field>
              </div>
              <SubmitButton>Crear plan</SubmitButton>
            </ActionForm>
          </Desplegable>

          <Link href="/convenios/servicios" className="btn-primary w-full">
            Agregar servicios con IA
          </Link>
          <Desplegable titulo="Nuevo servicio">
            <ActionForm action={crearServicio} className="card space-y-4 p-5">
              <div className="grid grid-cols-[110px_1fr] gap-3">
                <Field label="Código *">
                  <input name="codigo" className="input" placeholder="890201" required />
                </Field>
                <Field label="Nombre *">
                  <input name="nombre" className="input" placeholder="Consulta de primera vez…" required />
                </Field>
              </div>
              <Field label="Especialidad">
                <select name="especialidadId" className="input" defaultValue="">
                  <option value="">Todas</option>
                  {especialidades.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Precio particular (COP) *">
                <input name="precio" type="number" min={100} step={100} className="input" required />
              </Field>
              <SubmitButton>Agregar</SubmitButton>
            </ActionForm>
          </Desplegable>
        </aside>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, AlertTriangle, CalendarPlus, Droplet, HeartPulse, Lock, Pencil, Scale, ShieldAlert, ShieldCheck, Thermometer } from "lucide-react";
import { getPaciente } from "@/lib/queries";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { Avatar, Empty, EstadoBadge, LinkButton, StatCard } from "@/components/ui";
import { Ticks, Wave } from "@/components/ui/charts";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { accesoHC, auditarLectura, getHistoria, HORAS_EMERGENCIA, TIPOS_EMERGENCIA } from "@/lib/hc";
import { accesoEmergencia, crearEnmienda } from "@/lib/hc-actions";
import { packsDePaciente, packsParaVender } from "@/lib/packs";
import { venderPack } from "@/lib/packs-actions";
import { PackProgreso } from "@/components/pack-progreso";
import { Eliminar } from "@/components/ui/crud";
import { eliminarPaciente } from "@/lib/crud-actions";
import { edad, fmtFecha, fmtFechaHora, fmtMoneda } from "@/lib/fechas";

export default async function PacientePage({ params }: PageProps<"/pacientes/[id]">) {
  const u = await requerir("pacientes");
  const verCaja = puede(u.rol, "caja");
  const { id } = await params;
  const data = await getPaciente(Number(id));
  if (!data) notFound();
  const { paciente: p, turnos, pagos } = data;
  const nombre = `${p.nombres} ${p.apellidos}`;

  // Paso 7: la HC sólo la ve el médico tratante, o quien declara un acceso de emergencia.
  const acceso = await accesoHC(u, p.id);
  const verHistoria = acceso.ok;
  const historia = acceso.ok ? await getHistoria(p.id) : [];
  if (acceso.ok) await auditarLectura(u, p.id, acceso.via);
  const verPacks = puede(u.rol, "packs");
  const [susPacks, catalogo] = verPacks ? await Promise.all([packsDePaciente(p.id), puede(u.rol, "caja") ? packsParaVender() : []]) : [[], []];

  // Series de signos vitales (de la más antigua a la más reciente)
  const cronol = [...historia].reverse().map((h) => h.c);
  const serie = <K extends keyof (typeof cronol)[number]>(k: K) => cronol.map((c) => Number(c[k])).filter((v) => Number.isFinite(v) && v > 0);
  const ultima = historia[0]?.c;
  const pas = serie("presionSistolica");
  const fc = serie("frecuenciaCardiaca");
  const pesos = serie("peso");
  const temps = serie("temperatura");
  const imc = ultima?.peso && ultima?.talla ? Number(ultima.peso) / (ultima.talla / 100) ** 2 : null;
  const deuda = pagos.filter((x) => x.estado === "pendiente").reduce((a, x) => a + Number(x.monto), 0);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-8">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={nombre} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">{nombre}</h1>
            <p className="text-sm text-muted">
              {p.tipoDocumento} {p.documento} · {edad(p.fechaNacimiento) ?? "—"} años · {data.cobertura ?? "Particular"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/pacientes/${p.id}/editar`} className="btn-accion">
              <Pencil size={13} strokeWidth={1.8} /> Editar
            </Link>
            <Eliminar action={eliminarPaciente} id={p.id} nombre={`${p.nombres} ${p.apellidos}`} aviso="Solo se puede si no tiene turnos, consultas ni pagos." />
          </div>
        </div>

        {p.alergias && (
          <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">
            <AlertTriangle size={16} /> Alergias: {p.alergias}
          </p>
        )}

        {acceso.ok && acceso.via === "emergencia" && (
          <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <ShieldAlert size={16} /> Acceso de emergencia hasta las {fmtFechaHora(acceso.hasta).split(" ").pop()}. Todo lo que abras queda registrado.
          </p>
        )}

        {verHistoria && (
          <>
            <section className="space-y-4">
              <h2 className="section-title">Signos vitales</h2>
              {!ultima ? (
                <Empty>Aún no hay consultas registradas.</Empty>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <StatCard
                    icon={Droplet}
                    label="Presión arterial"
                    value={`${ultima.presionSistolica ?? "—"}/${ultima.presionDiastolica ?? "—"} mmHg`}
                    chart={<Ticks data={pas.slice(-12)} />}
                    chip={ultima.presionSistolica ?? "—"}
                    chipSub={`/${ultima.presionDiastolica ?? "—"}`}
                  />
                  <StatCard
                    icon={HeartPulse}
                    label="Frecuencia cardíaca"
                    value={`${ultima.frecuenciaCardiaca ?? "—"} lpm`}
                    tone="brand"
                    chart={<Wave data={fc.length > 1 ? fc : [70, 90, 60, 95, 70]} className="h-full w-full" />}
                    chip={ultima.frecuenciaCardiaca ?? "—"}
                    chipSub="lpm"
                  />
                  <StatCard
                    icon={Scale}
                    label="Peso · IMC"
                    value={`${ultima.peso ?? "—"} kg · ${imc ? imc.toFixed(1) : "—"}`}
                    chart={<Wave data={pesos.length > 1 ? pesos : [1, 1]} className="h-full w-full" dot />}
                    chip={ultima.talla ?? "—"}
                    chipSub="cm"
                  />
                  <StatCard
                    icon={Thermometer}
                    label="Temperatura · SpO₂"
                    value={`${ultima.temperatura ?? "—"} °C`}
                    chart={<Wave data={temps.length > 1 ? temps : [1, 1]} className="h-full w-full" dot />}
                    chip={ultima.saturacion ? `${ultima.saturacion}%` : "—"}
                    chipSub="SpO₂"
                    chipTone="brand"
                  />
                </div>
              )}
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="section-title">Historia clínica</h2>
                {puede(u.rol, "consultar") && <LinkButton href={`/pacientes/${p.id}/consulta`}>Nueva consulta</LinkButton>}
              </div>
              {historia.length === 0 && <Empty>Sin evoluciones registradas.</Empty>}
              <ol className="relative space-y-4 border-l border-line pl-6">
                {historia.map(({ c, profesional, registro, especialidad, integra, enmiendas }) => (
                  <li key={c.id} id={`consulta-${c.id}`} className="relative scroll-mt-24">
                    <span className="absolute -left-[31px] top-5 size-3 rounded-full bg-brand ring-4 ring-frame" />
                    <article className="card p-5">
                      <header className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold">{c.motivo}</h3>
                        <time className="text-xs text-muted">{fmtFechaHora(c.fecha)}</time>
                      </header>
                      <p className="text-xs text-muted">
                        {profesional} · {especialidad}
                      </p>
                      <p
                        className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${integra ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-danger"}`}
                        title={c.huella ? `Huella SHA-256: ${c.huella}` : undefined}
                      >
                        {integra ? <ShieldCheck size={12} /> : <AlertTriangle size={12} />}
                        {integra
                          ? `Firmada por ${profesional}${registro ? ` (${registro})` : ""} · ${c.firmadaEn ? fmtFechaHora(c.firmadaEn) : ""}`
                          : "¡Alterada! El contenido no coincide con la firma"}
                      </p>
                      {c.diagnostico && (
                        <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand">
                          {c.codigoCie10 && <span className="font-bold">{c.codigoCie10}</span>} {c.diagnostico}
                        </p>
                      )}
                      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                        {c.anamnesis && <Item t="Subjetivo (anamnesis)" v={c.anamnesis} />}
                        {c.examenFisico && <Item t="Objetivo (examen físico)" v={c.examenFisico} />}
                        {c.tratamiento && <Item t="Plan / indicaciones" v={c.tratamiento} />}
                        {c.receta && <Item t="Receta" v={c.receta} />}
                      </dl>
                      {enmiendas.map(({ e, profesional: autor }) => (
                        <div key={e.id} className="mt-3 rounded-xl border-l-4 border-amber-400 bg-amber-50/60 p-3 text-[13px]">
                          <p className="text-xs font-semibold text-amber-800">
                            Enmienda · {fmtFechaHora(e.fecha)} · {autor} — {e.motivo}
                          </p>
                          <p className="mt-1 whitespace-pre-line">{e.texto}</p>
                        </div>
                      ))}
                      {u.profesionalId === c.profesionalId && (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-xs font-semibold text-brand">Agregar enmienda</summary>
                          <ActionForm action={crearEnmienda} className="mt-3 space-y-3">
                            <input type="hidden" name="consultaId" value={c.id} />
                            <input name="motivo" className="input" placeholder="Motivo (p. ej. dosis mal digitada)" required minLength={5} maxLength={200} />
                            <textarea name="texto" className="input" placeholder="Corrección o información agregada" required minLength={5} />
                            <SubmitButton>Firmar enmienda</SubmitButton>
                          </ActionForm>
                        </details>
                      )}
                    </article>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
        {!acceso.ok && !acceso.puedeSolicitar && (
          <p className="flex items-center gap-2 rounded-xl border border-dashed border-line px-4 py-6 text-sm text-muted">
            <Lock size={16} /> La historia clínica y los signos vitales sólo son visibles para el personal médico.
          </p>
        )}
        {!acceso.ok && acceso.puedeSolicitar && (
          <section className="card space-y-4 p-6">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-700">
                <Lock size={18} />
              </span>
              <div>
                <h2 className="font-semibold">Historia clínica reservada</h2>
                <p className="text-sm text-muted">
                  No eres profesional tratante de este paciente. Si lo necesitas, declara un acceso de emergencia: dura {HORAS_EMERGENCIA} horas y queda registrado con tu nombre y el motivo para revisión.
                </p>
              </div>
            </div>
            <ActionForm action={accesoEmergencia} className="grid gap-3 sm:grid-cols-[220px_1fr]">
              <input type="hidden" name="pacienteId" value={p.id} />
              <select name="tipo" className="input" required defaultValue="">
                <option value="" disabled>
                  Tipo de acceso…
                </option>
                {TIPOS_EMERGENCIA.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input name="motivo" className="input" placeholder="Motivo concreto (mín. 20 letras)" required minLength={20} />
              <div className="sm:col-span-2">
                <SubmitButton>Abrir con acceso de emergencia</SubmitButton>
              </div>
            </ActionForm>
          </section>
        )}
      </div>

      <aside className="space-y-6">
        <section className="space-y-4">
          <h2 className="section-title">Datos del paciente</h2>
          <div className="card space-y-2 p-3 text-sm">
            <Row k="Teléfono" v={p.telefono} />
            <Row k="Correo" v={p.email} />
            <Row k="Dirección" v={p.direccion} />
            <Row k="Nacimiento" v={p.fechaNacimiento} />
            <Row k="Grupo sanguíneo" v={p.grupoSanguineo} />
            <Row k="N.º afiliado" v={p.numeroAfiliado} />
            {verHistoria && p.antecedentes && (
              <div className="rounded-xl bg-well p-3">
                <p className="label">Antecedentes</p>
                <p className="mt-1 text-[13px]">{p.antecedentes}</p>
              </div>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Turnos</h2>
          <div className="card space-y-1 p-2">
            {turnos.length === 0 && <Empty>Sin turnos.</Empty>}
            {turnos.slice(0, 6).map(({ t, profesional, sede }) => (
              <div key={t.id} className="flex items-center gap-3 rounded-xl bg-well/60 p-2.5">
                <Activity size={15} className="text-brand" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">{fmtFechaHora(t.inicio)}</span>
                  <span className="block truncate text-[11px] text-muted">
                    {profesional} · {sede}
                  </span>
                </span>
                <EstadoBadge estado={t.estado} />
              </div>
            ))}
            {puede(u.rol, "agendar") && (
              <Link href={`/agenda/nuevo?paciente=${p.id}`} className="btn-primary mt-2 w-full">
                Agendar turno <CalendarPlus size={16} strokeWidth={1.8} />
              </Link>
            )}
          </div>
        </section>

        {verPacks && (susPacks.length > 0 || catalogo.length > 0) && (
          <section className="space-y-4">
            <h2 className="section-title">Paquetes de sesiones</h2>
            <div className="card space-y-2 p-3">
              {susPacks.map((x) => (
                <Link key={x.v.id} href={`/packs/${x.v.id}`} className={`block rounded-xl bg-well/60 p-3 hover:ring-1 hover:ring-brand ${x.v.anulado ? "opacity-50" : ""}`}>
                  <p className="flex justify-between gap-2 text-[13px] font-semibold">
                    <span className="truncate">{x.pack}</span>
                    <span className="shrink-0 text-[11px] font-normal text-muted">{x.v.anulado ? "Anulado" : `vence ${x.v.venceEn}`}</span>
                  </p>
                  <div className="mt-2">
                    <PackProgreso sesiones={x.v.sesiones} consumidas={x.consumidas} agendadas={x.agendadas} />
                  </div>
                </Link>
              ))}
              {catalogo.length > 0 && (
                <ActionForm action={venderPack} className="space-y-2 rounded-xl border border-dashed border-line p-3">
                  <input type="hidden" name="pacienteId" value={p.id} />
                  <select name="packId" className="input" required defaultValue="">
                    <option value="" disabled>
                      Vender un paquete…
                    </option>
                    {catalogo.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} · {fmtMoneda(c.precio)}
                      </option>
                    ))}
                  </select>
                  <select name="metodo" className="input" defaultValue="tarjeta" aria-label="Medio de pago">
                    <option value="efectivo">Efectivo</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="transferencia">Transferencia</option>
                  </select>
                  <SubmitButton>Cobrar y crear paquete</SubmitButton>
                </ActionForm>
              )}
            </div>
          </section>
        )}

        {verCaja && (
          <section className="space-y-4">
            <h2 className="section-title">Cuenta</h2>
            <div className="card p-4">
              <p className="label">Saldo pendiente</p>
              <p className={`text-2xl font-semibold ${deuda ? "text-danger" : ""}`}>{fmtMoneda(deuda)}</p>
              <ul className="mt-3 space-y-1.5 text-[13px]">
                {pagos.slice(0, 5).map((x) => (
                  <li key={x.id} className="flex justify-between gap-2">
                    <span className="truncate text-muted">
                      {fmtFecha(x.fecha)} · {x.concepto}
                    </span>
                    <span className={x.estado === "pendiente" ? "font-semibold text-danger" : "font-semibold"}>{fmtMoneda(x.monto)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}

function Item({ t, v }: { t: string; v: string }) {
  return (
    <div className="rounded-xl bg-well p-3">
      <dt className="label">{t}</dt>
      <dd className="mt-1 whitespace-pre-line text-[13px]">{v}</dd>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string | null }) {
  return (
    <div className="flex justify-between gap-3 rounded-xl px-2 py-1.5">
      <span className="text-muted">{k}</span>
      <span className="truncate text-right font-medium">{v ?? "—"}</span>
    </div>
  );
}

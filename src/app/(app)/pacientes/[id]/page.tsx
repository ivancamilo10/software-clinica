import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, AlertTriangle, CalendarPlus, Lock, Pencil, Printer, ShieldAlert, Stethoscope } from "@/components/iconos";
import { getPaciente, getPagosPaciente, getTurnosPaciente } from "@/lib/queries";
import { requerir } from "@/lib/auth";
import { ESTADOS_CIVILES, REGIMENES, sinAlergias } from "@/lib/hc-legal";
import { puede } from "@/lib/permisos";
import { Avatar, Empty, EstadoBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { accesoHC, auditarLecturaDiferida, getHistoria, HORAS_EMERGENCIA, TIPOS_EMERGENCIA } from "@/lib/hc";
import { accesoEmergencia, crearEnmienda } from "@/lib/hc-actions";
import { packsDePaciente, packsParaVender } from "@/lib/packs";
import { venderPack } from "@/lib/packs-actions";
import { PackProgreso } from "@/components/pack-progreso";
import { ConsultaVista } from "@/components/consulta-vista";
import { Eliminar } from "@/components/ui/crud";
import { eliminarPaciente } from "@/lib/crud-actions";
import { imc } from "@/lib/hc-plantilla";
import { getConsentimientosPaciente, tieneAutorizacionDatos } from "@/lib/consentimientos";
import { consentimientoFotos, getFotosPaciente, nombreTipoFoto } from "@/lib/fotos";
import { ESTADOS_PRESUPUESTO, listPresupuestos } from "@/lib/presupuestos";
import { archivarHistoria } from "@/lib/hc-actions";
import { getLineaTiempo } from "@/lib/linea-tiempo";
import { solicitudesPendientes } from "@/lib/solicitudes";
import { moduloActivo } from "@/lib/plan";
import { LineaTiempo } from "@/components/linea-tiempo";
import { Fototipo } from "@/components/fototipo";
import { SolicitudPendiente } from "@/components/solicitud-pendiente";
import { edad, fmtFecha, fmtFechaHora, fmtMoneda } from "@/lib/fechas";

export default async function PacientePage({ params }: PageProps<"/pacientes/[id]">) {
  const u = await requerir("pacientes");
  const verCaja = puede(u.rol, "caja");
  const verPacks = puede(u.rol, "packs");
  const { id } = await params;
  const pacienteId = Number(id);

  // Todo lo que no depende de lo demás se pide a la vez: la pantalla espera a la consulta más lenta, no a la suma.
  // La historia se adelanta sólo para roles que podrían verla; si no hay acceso, se descarta sin mostrarse.
  const verConsent = puede(u.rol, "verConsentimientos");
  const firmaConsent = puede(u.rol, "consentimientos");
  const verFacturas = puede(u.rol, "facturaElectronica");
  const verChat = puede(u.rol, "chat") && moduloActivo("whatsapp");
  const verFotos = puede(u.rol, "fotos");
  const verPresupuestos = puede(u.rol, "presupuestos");
  const [data, acceso, historiaPrevia, turnos, pagos, susPacks, catalogo, firmados, autorizaDatos, fotos, permisoFotos, presupuestosPaciente, solicitudes, sucesos] = await Promise.all([
    getPaciente(pacienteId),
    accesoHC(u, pacienteId),
    puede(u.rol, "historia") ? getHistoria(pacienteId) : null,
    getTurnosPaciente(pacienteId),
    verCaja ? getPagosPaciente(pacienteId) : [],
    verPacks ? packsDePaciente(pacienteId) : [],
    verPacks && verCaja ? packsParaVender() : [],
    verConsent ? getConsentimientosPaciente(pacienteId) : [],
    verConsent ? tieneAutorizacionDatos(pacienteId) : true,
    verFotos ? getFotosPaciente(pacienteId) : [],
    verFotos ? consentimientoFotos(pacienteId) : null,
    verPresupuestos ? listPresupuestos({ pacienteId }) : [],
    verConsent ? solicitudesPendientes(pacienteId) : [],
    // Lo clínico entra sólo si ya se comprobó el acceso; se vuelve a comprobar aquí porque corre en paralelo.
    accesoHC(u, pacienteId).then((a) => getLineaTiempo(pacienteId, { clinico: a.ok, facturas: verFacturas, chat: verChat, consentimientos: verConsent })),
  ]);
  if (!data) notFound();
  const { paciente: p } = data;
  const nombre = `${p.nombres} ${p.apellidos}`;

  // Paso 7: la HC sólo la ve el médico tratante, o quien declara un acceso de emergencia.
  const verHistoria = acceso.ok;
  const historia = acceso.ok ? (historiaPrevia ?? []) : [];
  if (acceso.ok) await auditarLecturaDiferida(u, p.id, acceso.via);

  const ultima = historia[0]?.c;
  // Último valor conocido de cada signo (si la consulta de hoy no midió el peso, se muestra el de la anterior).
  const ult = <K extends "presionSistolica" | "presionDiastolica" | "frecuenciaCardiaca" | "temperatura" | "saturacion" | "peso" | "talla">(k: K) => historia.find((h) => h.c[k])?.c[k] ?? null;
  const pesoUlt = ult("peso");
  const valorImc = imc(pesoUlt ? Number(pesoUlt) : null, ult("talla"));
  const deuda = pagos.filter((x) => x.estado === "pendiente").reduce((a, x) => a + Number(x.monto), 0);

  // Problemas del paciente: diagnósticos distintos con su última fecha.
  const problemas = new Map<string, { texto: string; veces: number; fecha: Date }>();
  for (const { c } of historia) {
    if (!c.diagnostico) continue;
    const clave = c.codigoCie10 ?? c.diagnostico;
    const previo = problemas.get(clave);
    problemas.set(clave, { texto: `${c.codigoCie10 ? `${c.codigoCie10} · ` : ""}${c.diagnostico}`, veces: (previo?.veces ?? 0) + 1, fecha: previo?.fecha ?? c.fecha });
  }

  const sis = ult("presionSistolica");
  const dia = ult("presionDiastolica");
  const fc = ult("frecuenciaCardiaca");
  const temp = ult("temperatura");
  const sat = ult("saturacion");
  const vitales: { k: string; v: string | null }[] = ultima
    ? [
        { k: "Presión arterial", v: sis || dia ? `${sis ?? "—"}/${dia ?? "—"} mmHg` : null },
        { k: "Frec. cardíaca", v: fc ? `${fc} lpm` : null },
        { k: "Temperatura", v: temp ? `${temp} °C` : null },
        { k: "SpO₂", v: sat ? `${sat}%` : null },
        { k: "Peso", v: pesoUlt ? `${pesoUlt} kg` : null },
        { k: "IMC", v: valorImc ? `${valorImc.valor.toFixed(1)} · ${valorImc.categoria}` : null },
      ].filter((x) => x.v)
    : [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={nombre} size="lg" />
          <div className="min-w-0 flex-1 basis-56">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">{nombre}</h1>
            <p className="text-sm text-muted">
              {p.tipoDocumento} {p.documento} · {edad(p.fechaNacimiento) ?? "—"} años · {data.cobertura ?? "Particular"}
              {p.archivadoEn && <span className="pill ml-2 bg-well text-ink">En archivo pasivo</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {puede(u.rol, "consultar") && verHistoria && (
              <Link href={`/pacientes/${p.id}/consulta`} className="btn-primary">
                <Stethoscope size={16} /> Nueva consulta
              </Link>
            )}
            {verHistoria && (
              <Link href={`/pacientes/${p.id}/historia`} className="btn-accion" title="Documento completo de la historia clínica, listo para imprimir o guardar en PDF">
                <Printer size={13} /> Imprimir historia
              </Link>
            )}
            {verHistoria && (
              <Link href={`/pacientes/${p.id}/dermatologia`} className="btn-accion">
                Ficha dermatológica
              </Link>
            )}
            {puede(u.rol, "editarPaciente") && (
              <>
                <Link href={`/pacientes/${p.id}/editar`} className="btn-accion">
                  <Pencil size={13} /> Editar
                </Link>
                <Eliminar action={eliminarPaciente} id={p.id} nombre={`${p.nombres} ${p.apellidos}`} aviso="Solo se puede si no tiene turnos, consultas ni pagos." />
              </>
            )}
          </div>
        </div>

        {p.alergias && sinAlergias(p.alergias) && <p className="text-sm text-muted">Alergias: {p.alergias}</p>}
        {p.alergias && !sinAlergias(p.alergias) && (
          <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">
            <AlertTriangle size={16} /> Alergias: {p.alergias}
          </p>
        )}

        {p.fototipo && <Fototipo valor={p.fototipo} />}

        {acceso.ok && acceso.via === "emergencia" && (
          <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <ShieldAlert size={16} /> Acceso de emergencia hasta las {fmtFechaHora(acceso.hasta).split(" ").pop()}. Todo lo que abras queda registrado.
          </p>
        )}

        {verHistoria && (
          <>
            {(vitales.length > 0 || problemas.size > 0 || p.antecedentes) && (
              <section className="card space-y-4 p-5">
                <h2 className="section-title">Resumen clínico</h2>
                {problemas.size > 0 && (
                  <div>
                    <p className="label">Diagnósticos registrados</p>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {[...problemas.values()].map((x) => (
                        <li key={x.texto} className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand" title={`Última vez: ${fmtFecha(x.fecha)}`}>
                          {x.texto}
                          {x.veces > 1 ? ` ×${x.veces}` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {p.antecedentes && (
                  <div>
                    <p className="label">Antecedentes</p>
                    <p className="mt-1 whitespace-pre-line text-[13.5px]">{p.antecedentes}</p>
                  </div>
                )}
                {vitales.length > 0 && ultima && (
                  <div>
                    <p className="label">Últimos signos vitales registrados</p>
                    <dl className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                      {vitales.map((x) => (
                        <div key={x.k} className="rounded-xl bg-well px-3 py-2">
                          <dt className="text-[11px] text-muted">{x.k}</dt>
                          <dd className="text-[13px] font-semibold">{x.v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </section>
            )}

            <section className="space-y-4">
              <h2 className="section-title">Historia clínica</h2>
              {historia.length === 0 && <Empty>Sin evoluciones registradas.</Empty>}
              <ol className="space-y-4">
                {historia.map((fila, i) => {
                  const { c, profesional } = fila;
                  const enmienda = puede(u.rol, "consultar") && u.profesionalId === c.profesionalId && (
                    <details className="mt-4 print:hidden">
                      <summary className="cursor-pointer text-xs font-semibold text-brand">Agregar nota aclaratoria</summary>
                      <ActionForm action={crearEnmienda} className="mt-3 space-y-3">
                        <input type="hidden" name="consultaId" value={c.id} />
                        <input name="motivo" className="input" placeholder="Motivo (p. ej. dosis mal digitada)" required minLength={5} maxLength={200} />
                        <textarea name="texto" className="input" placeholder="Corrección o información agregada" required minLength={5} />
                        <p className="text-xs text-muted">La consulta original no cambia. La nota queda debajo, firmada con tu nombre, registro y hora.</p>
                        <SubmitButton>Firmar nota aclaratoria</SubmitButton>
                      </ActionForm>
                    </details>
                  );
                  // La consulta más reciente va abierta; las anteriores, plegadas en una línea.
                  return (
                    <li key={c.id} id={`consulta-${c.id}`} className="scroll-mt-24">
                      {i === 0 ? (
                        <ConsultaVista fila={fila}>{enmienda}</ConsultaVista>
                      ) : (
                        <details className="group">
                          <summary className="card flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 transition hover:bg-white group-open:rounded-b-none">
                            <span className="w-24 shrink-0 text-xs font-semibold tabular-nums text-muted">{fmtFecha(c.fecha)}</span>
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.motivo}</span>
                            {c.diagnostico && <span className="max-w-xs truncate text-xs font-medium text-brand">{c.diagnostico}</span>}
                            <span className="text-xs text-muted">{profesional}</span>
                          </summary>
                          <ConsultaVista fila={fila}>{enmienda}</ConsultaVista>
                        </details>
                      )}
                    </li>
                  );
                })}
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

        <section className="space-y-4">
          <h2 className="section-title">Todo lo que ha pasado</h2>
          <LineaTiempo sucesos={sucesos} />
        </section>
      </div>

      <aside className="space-y-6">
        <section className="space-y-4">
          <h2 className="section-title">Datos del paciente</h2>
          <div className="card space-y-2 p-3 text-sm">
            <Row k="Teléfono" v={p.telefono} />
            <Row k="WhatsApp" v={p.telefonoWhatsapp} />
            <Row k="Correo" v={p.email} />
            <Row k="Dirección" v={p.direccion} />
            <Row k="Nacimiento" v={p.fechaNacimiento} />
            <Row k="Grupo sanguíneo" v={p.grupoSanguineo} />
            <Row k="Estado civil" v={ESTADOS_CIVILES.find((x) => x.v === p.estadoCivil)?.l ?? null} />
            <Row k="N.º afiliado" v={p.numeroAfiliado} />
            <Row k="Municipio" v={p.municipio} />
            <Row k="Ocupación" v={p.ocupacion} />
            <Row k="En emergencia, llamar a" v={p.emergenciaNombre && [p.emergenciaNombre, p.emergenciaParentesco && `(${p.emergenciaParentesco})`, p.emergenciaTelefono].filter(Boolean).join(" ")} />
            <Row k="Vinculación en salud" v={REGIMENES.find((x) => x.v === p.regimen)?.l ?? null} />
            {p.fechaRetencionMinima && <Row k="Historia: conservar hasta" v={p.fechaRetencionMinima} />}
          </div>
          {puede(u.rol, "configuracion") && p.ultimaAtencion && (
            <form action={archivarHistoria}>
              <input type="hidden" name="id" value={p.id} />
              <button className="text-[13px] font-semibold text-brand hover:underline">{p.archivadoEn ? "Reactivar historia" : "Pasar a archivo pasivo"}</button>
            </form>
          )}
        </section>

        {verConsent && (
          <section className="space-y-4">
            <h2 className="section-title">Consentimientos</h2>
            <div className="card space-y-2 p-3 text-sm">
              {!autorizaDatos && (
                <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> Falta la autorización de tratamiento de datos personales.
                </p>
              )}
              {firmados.length === 0 && <Empty>Sin consentimientos firmados.</Empty>}
              {firmados.map((c) => (
                <Link key={c.id} href={`/pacientes/${p.id}/consentimiento/${c.id}`} className="flex items-center gap-2 rounded-lg bg-well/60 p-2.5 transition hover:bg-well">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{c.titulo}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {fmtFecha(c.fecha)}
                      {c.procedimiento ? ` · ${c.procedimiento}` : ""}
                    </span>
                  </span>
                  <span className={`pill text-[10px] ${c.decision === "acepta" && !c.revocadoEn ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-danger"}`}>{c.revocadoEn ? "Revocado" : c.decision === "acepta" ? "Acepta" : "No acepta"}</span>
                </Link>
              ))}
              {solicitudes.map((x) => (
                <SolicitudPendiente key={x.s.id} id={x.s.id} token={x.s.token} titulo={x.titulo} pacienteId={p.id} plantillaId={x.s.plantillaId} turnoId={x.s.turnoId} procedimiento={x.s.procedimiento} enviado={x.s.enviadoEn ? fmtFechaHora(x.s.enviadoEn) : null} vence={fmtFecha(x.s.venceEn)} />
              ))}
              {firmaConsent && (
                <Link href={`/pacientes/${p.id}/consentimiento`} className="btn-ghost w-full justify-center">
                  Firmar consentimiento
                </Link>
              )}
            </div>
          </section>
        )}

        {verPresupuestos && (
          <section className="space-y-4">
            <h2 className="section-title">Presupuestos</h2>
            <div className="card space-y-2 p-3">
              {presupuestosPaciente.length === 0 && <Empty>Sin presupuestos.</Empty>}
              {presupuestosPaciente.map((x) => (
                <Link key={x.p.id} href={`/presupuestos/${x.p.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-well/60 px-3 py-2 text-xs hover:bg-brand-50">
                  <span className="min-w-0 truncate font-semibold">{x.p.titulo}</span>
                  <span className={`pill shrink-0 ${ESTADOS_PRESUPUESTO[x.p.estado as keyof typeof ESTADOS_PRESUPUESTO].cls}`}>{ESTADOS_PRESUPUESTO[x.p.estado as keyof typeof ESTADOS_PRESUPUESTO].label}</span>
                </Link>
              ))}
              <Link href={`/presupuestos/nuevo?paciente=${p.id}`} className="btn-ghost w-full justify-center text-xs">
                Nuevo presupuesto
              </Link>
            </div>
          </section>
        )}
        {verFotos && (
          <section className="space-y-4">
            <h2 className="section-title">Fotos antes y después</h2>
            <div className="card space-y-3 p-3">
              {!permisoFotos && (
                <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> Para tomar fotos primero hay que firmar el consentimiento fotográfico.
                </p>
              )}
              {fotos.length === 0 && <Empty>Sin fotos.</Empty>}
              {fotos.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {fotos.slice(0, 6).map((f) => (
                    <a key={f.id} href={`/api/fotos/${f.id}`} target="_blank" rel="noreferrer" className="group relative block overflow-hidden rounded-lg bg-well">
                      {/* eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión */}
                      <img src={`/api/fotos/${f.id}?m=1`} alt={`${nombreTipoFoto(f.tipo)} · ${f.zona ?? "foto"}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition group-hover:scale-105" />
                      <span className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${f.tipo === "antes" ? "bg-ink/70" : f.tipo === "despues" ? "bg-brand" : "bg-stone-500"}`}>{nombreTipoFoto(f.tipo)}</span>
                      <span className="block truncate bg-card px-2 py-1 text-[10.5px] text-muted">
                        {fmtFecha(f.fecha)}
                        {f.zona ? ` · ${f.zona}` : ""}
                      </span>
                    </a>
                  ))}
                </div>
              )}
              {fotos.length > 0 && (
                <Link href={`/pacientes/${p.id}/fotos`} className="btn-ghost w-full text-xs">
                  Comparar antes y después
                </Link>
              )}
              <Link href={permisoFotos ? `/fotos?paciente=${p.id}` : `/pacientes/${p.id}/consentimiento?tipo=imagenes`} className="btn-ghost w-full justify-center text-xs">
                {permisoFotos ? "Tomar foto" : "Firmar consentimiento fotográfico"}
              </Link>
            </div>
          </section>
        )}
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
                Agendar turno <CalendarPlus size={16} />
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

function Row({ k, v }: { k: string; v: string | null }) {
  return (
    <div className="flex justify-between gap-3 rounded-xl px-2 py-1.5">
      <span className="text-muted">{k}</span>
      <span className="truncate text-right font-medium">{v ?? "—"}</span>
    </div>
  );
}

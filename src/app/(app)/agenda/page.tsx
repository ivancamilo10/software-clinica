import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CalendarClock, Check, DoorOpen, FileSignature, MessageCircle, Play, UserX, X } from "@/components/iconos";
import { getAgenda, listProfesionales } from "@/lib/queries";
import { AccionTurno, AtenderBtn, EstadoBtn } from "@/components/turno-botones";
import { Avatar, Empty, ESTADOS, EstadoBadge, Fichas, LinkButton, PageHeader } from "@/components/ui";
import { aMinutos, fmtDiaISO, fmtHora, horaHHMM, hoyISO, sumarDias } from "@/lib/fechas";
import type { EstadoTurno } from "@/db/schema";
import { rotuloSobreturno } from "@/lib/urgencias";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { atiende, puede } from "@/lib/permisos";
import { getHuecos } from "@/lib/huecos";
import { listSalas } from "@/lib/salas";
import { moduloActivo } from "@/lib/plan";
import { mandarCuestionario } from "@/lib/chat-actions";
import { mandarIndicaciones } from "@/lib/salas-actions";
import { VistaToggle } from "@/components/vista-toggle";
import { AgendaCuadricula, MarcaSinPago } from "@/components/agenda-cuadricula";
import { FiltrosAgenda, leerFiltros, qsFiltros } from "@/components/filtros-agenda";

export const metadata: Metadata = { title: "Agenda" };

const ORIGEN: Record<string, string> = { portal: "Web", whatsapp: "WhatsApp" };

/** No retrasa la agenda: aparece cuando está calculado. */
async function AvisoHuecos({ sedeId }: { sedeId: number }) {
  const n = (await getHuecos(sedeId)).length;
  if (!n) return null;
  return (
    <Link href="/huecos" className="mb-4 flex w-fit items-center gap-2 rounded-lg bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand hover:underline">
      {n === 1 ? "Se liberó una hora: mira a quién ofrecérsela" : `Se liberaron ${n} horas: mira a quién ofrecérselas`}
    </Link>
  );
}

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  await connection(); // la fecha de "hoy" se calcula por request
  const u = await requerir("agenda");
  const sede = await requerirSede();
  const sp = await searchParams;
  const hoy = hoyISO();
  const fecha = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : hoy;
  const filtro = leerFiltros(sp, u);
  const vista = sp.vista === "lista" || sp.vista === "salas" ? sp.vista : "profesionales";
  const puedeAgendar = puede(u.rol, "agendar");
  const opera = puede(u.rol, "operarAgenda");
  const puedeAtender = (proId: number) => atiende(u) && u.profesionalId === proId;
  const [turnos, pros, salas] = await Promise.all([getAgenda(fecha, sede.id, filtro), listProfesionales({ soloActivos: true, sedeId: sede.id }), listSalas(sede.id)]);

  const qs = qsFiltros(filtro);
  const url = (f: string, v: string = vista) => `/agenda?fecha=${f}${qs}${v === "profesionales" ? "" : `&vista=${v}`}`;
  // Columnas por profesional o por sala. Una cita de alguien desactivado o sin sala también se muestra: no se puede perder de vista.
  const porSala = vista === "salas";
  const columnas: { id: number; nombre: string; especialidad?: string }[] = porSala
    ? salas.filter(({ s }) => !filtro.salaId || s.id === filtro.salaId).map(({ s }) => ({ id: s.id, nombre: s.nombre, especialidad: s.descripcion ?? undefined }))
    : pros.filter(({ p }) => !filtro.profesionalId || p.id === filtro.profesionalId).map(({ p, especialidad }) => ({ id: p.id, nombre: p.nombre, especialidad }));
  const enColumnas = turnos.map((t) => ({ ...t, columnaId: porSala ? (t.salaId ?? 0) : t.profesionalId }));
  for (const t of enColumnas) if (!columnas.some((c) => c.id === t.columnaId)) columnas.push({ id: t.columnaId, nombre: porSala ? (t.sala ?? "Sin sala") : t.profesional });
  const cuenta = (e: EstadoTurno) => turnos.filter((t) => t.estado === e).length;

  return (
    <div>
      <PageHeader title="Agenda" subtitle={sede.nombre} action={puedeAgendar && <LinkButton href={`/agenda/nuevo?fecha=${fecha >= hoy ? fecha : hoy}`}>Nuevo turno</LinkButton>} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <VistaToggle actual="dia" fecha={fecha} qs={qs} />
        <div className="flex items-center gap-1">
          <Link href={url(sumarDias(fecha, -1))} className="btn-circle !size-10" aria-label="Día anterior">
            <ArrowLeft size={16} />
          </Link>
          <span className="min-w-52 px-1 text-center font-semibold first-letter:uppercase">{fmtDiaISO(fecha)}</span>
          <Link href={url(sumarDias(fecha, 1))} className="btn-circle !size-10" aria-label="Día siguiente">
            <ArrowRight size={16} />
          </Link>
        </div>
        {fecha !== hoy && (
          <Link href={url(hoy)} className="btn-ghost">
            Hoy
          </Link>
        )}
        <form action="/agenda" className="flex items-center gap-2">
          <input type="hidden" name="profesional" value={filtro.profesionalId ?? "todos"} />
          {vista !== "profesionales" && <input type="hidden" name="vista" value={vista} />}
          <input type="date" name="fecha" defaultValue={fecha} className="input h-10 w-40" aria-label="Ir a fecha" />
          <button className="btn-accion">Ir</button>
        </form>
      </div>

      {puedeAgendar && (
        <Suspense>
          <AvisoHuecos sedeId={sede.id} />
        </Suspense>
      )}

      <FiltrosAgenda base="/agenda" oculto={{ fecha, ...(vista !== "profesionales" && { vista }) }} sedeId={sede.id} filtro={filtro} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Fichas
          etiqueta="Forma de ver el día"
          actual={vista}
          opciones={[
            { v: "profesionales", l: "Por profesional", href: url(fecha, "profesionales") },
            ...(salas.length ? [{ v: "salas", l: "Por sala", href: url(fecha, "salas") }] : []),
            { v: "lista", l: "Lista con acciones", href: url(fecha, "lista") },
          ]}
        />
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {(["pendiente", "confirmado", "en_sala", "en_atencion", "atendido", "ausente"] as EstadoTurno[]).map((e) => (
            <span key={e} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: ESTADOS[e].color }} />
              {ESTADOS[e].label} <b className="font-semibold text-ink">{cuenta(e)}</b>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <MarcaSinPago />
            Sin pago
          </span>
        </p>
      </div>

      {vista !== "lista" && <AgendaCuadricula turnos={enColumnas} columnas={columnas} ahora={fecha === hoy ? aMinutos(horaHHMM(new Date())) : undefined} />}
      {vista === "lista" && (
        <section className="card px-2">
          {turnos.length === 0 && <Empty>No hay citas para este día con estos filtros.</Empty>}
          <ul className="divide-y divide-line">
            {turnos.map((t) => {
              const porVenir = t.estado === "pendiente" || t.estado === "confirmado";
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3.5">
                  <div className="w-14">
                    <p className="font-semibold tabular-nums">{fmtHora(t.inicio)}</p>
                    <p className="text-[13px] text-muted">{t.duracion} min</p>
                  </div>
                  <Avatar name={t.paciente} />
                  <div className="min-w-52 flex-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Link href={`/pacientes/${t.pacienteId}`} className="font-semibold hover:text-brand">
                        {t.paciente}
                      </Link>
                      {t.sinPago && <MarcaSinPago />}
                    </span>
                    <p className="text-[13px] text-muted">{[t.servicio ?? t.motivo ?? "Consulta", t.profesional, t.sala].filter(Boolean).join(", ")}</p>
                    <p className="mt-0.5 flex flex-wrap gap-1.5">
                      {t.sobreturno && <span className="pill bg-rose-50 text-danger">{rotuloSobreturno(t.motivo)}</span>}
                      {t.packVendidoId && (
                        <Link href={`/packs/${t.packVendidoId}`} className="pill bg-emerald-50 text-emerald-800" title="Sesión de un paquete prepagado: no se cobra">
                          Paquete
                        </Link>
                      )}
                      {ORIGEN[t.origen] && <span className="pill bg-well text-ink">Agendó por {ORIGEN[t.origen]}</span>}
                      {t.exigeConsentimiento && (
                        <Link href={`/pacientes/${t.pacienteId}/consentimiento?turno=${t.id}`} className={`pill ${t.consentimientoFirmado ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
                          <FileSignature size={12} /> {t.consentimientoFirmado ? "Consentimiento firmado" : "Falta consentimiento"}
                        </Link>
                      )}
                      {t.cuestionario && <span className="pill bg-well text-ink">Cuestionario {t.cuestionario === "completa" ? "respondido" : t.cuestionario === "omitida" ? "omitido" : "enviado"}</span>}
                    </p>
                  </div>
                  <EstadoBadge estado={t.estado} />
                  {opera && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {t.estado === "pendiente" && <EstadoBtn id={t.id} estado="confirmado" label="Confirmar" icon={<Check size={14} />} />}
                      {porVenir && <EstadoBtn id={t.id} estado="en_sala" label="Llegó" icon={<DoorOpen size={14} />} />}
                      {t.estado === "en_sala" && <EstadoBtn id={t.id} estado="en_atencion" label="Pasó a consulta" icon={<Play size={14} />} />}
                      {puedeAtender(t.profesionalId) && !["atendido", "cancelado", "reprogramado"].includes(t.estado) && !t.tieneConsulta && <AtenderBtn pacienteId={t.pacienteId} turnoId={t.id} profesionalId={t.profesionalId} />}
                      {puedeAgendar && ["pendiente", "confirmado", "ausente"].includes(t.estado) && (
                        <Link href={`/agenda/nuevo?reprogramar=${t.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-muted hover:bg-well hover:text-ink">
                          <CalendarClock size={14} /> Reprogramar
                        </Link>
                      )}
                      {porVenir && moduloActivo("ia") && !t.cuestionario && t.inicio > new Date() && <AccionTurno action={mandarCuestionario} turnoId={t.id} label="Enviar cuestionario" icon={<MessageCircle size={14} />} />}
                      {t.estado === "atendido" && <AccionTurno action={mandarIndicaciones} turnoId={t.id} label="Enviar indicaciones" icon={<MessageCircle size={14} />} />}
                      {porVenir && (
                        <>
                          <EstadoBtn id={t.id} estado="ausente" label="No asistió" icon={<UserX size={14} />} subtle />
                          <EstadoBtn id={t.id} estado="cancelado" label="Cancelar" icon={<X size={14} />} subtle />
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

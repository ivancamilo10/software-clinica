import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CalendarOff, Search } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { requerirSede } from "@/lib/sede";
import { getTurno, listProfesionales } from "@/lib/queries";
import { salasCompatibles } from "@/lib/salas";
import { pacientePorId } from "@/lib/buscar-actions";
import { BuscadorPaciente } from "@/components/buscador-paciente";
import { getDisponibilidad, proximoConHorario } from "@/lib/disponibilidad";
import { servicioPorDefecto, serviciosPara } from "@/lib/tarifas";
import { crearTurno } from "@/lib/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Aviso, Empty, Field, PageHeader } from "@/components/ui";
import { fmtDiaISO, fmtFechaHora, horaHHMM, hoyISO, sumarDias } from "@/lib/fechas";

export const metadata: Metadata = { title: "Nuevo turno" };

export default async function NuevoTurnoPage({ searchParams }: PageProps<"/agenda/nuevo">) {
  await connection(); // la fecha de "hoy" se calcula por request
  const u = await requerir("agendar");
  const sede = await requerirSede();
  const sp = await searchParams;
  const hoy = hoyISO();
  // Mover una cita: misma persona, mismo servicio y profesional; sólo cambia la hora.
  const vieja = Number(sp.reprogramar) ? await getTurno(Number(sp.reprogramar)) : null;
  const reprogramar = vieja && vieja.sedeId === sede.id && ["pendiente", "confirmado", "ausente", "cancelado"].includes(vieja.estado) ? vieja : null;
  const fecha = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) && sp.fecha >= hoy ? sp.fecha : hoy;
  const hora = typeof sp.hora === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(sp.hora) ? sp.hora : undefined;
  const pacienteSel = reprogramar ? String(reprogramar.pacienteId) : typeof sp.paciente === "string" ? sp.paciente : "";
  const [pacInicial, pros] = await Promise.all([pacientePorId(Number(pacienteSel)), listProfesionales({ soloActivos: true, sedeId: sede.id })]);
  // Si en la sede sólo atiende una persona, no hace falta elegirla.
  const profesionalId = Number(sp.profesional) || reprogramar?.profesionalId || (pros.length === 1 ? pros[0].p.id : undefined);
  const pro = pros.find(({ p }) => p.id === profesionalId);
  const [svs, svDefecto] = pro ? await Promise.all([serviciosPara(pro.p.especialidadId), servicioPorDefecto(pro.p.especialidadId)]) : [[], null];
  // El servicio define cuánto dura la cita y en qué salas se puede hacer.
  const servicioId = Number(sp.servicio) || reprogramar?.servicioId || svDefecto || undefined;
  const servicio = svs.find((s) => s.id === servicioId);
  const [disp, salas] = pro ? await Promise.all([getDisponibilidad(pro.p.id, sede.id, fecha, servicio?.duracion, hora), salasCompatibles(sede.id, servicio?.id)]) : [null, []];

  const sinHorario = pro && disp && !disp.bloqueo && disp.slots.length === 0 ? await proximoConHorario(pro.p.id, sede.id, fecha) : null;

  // La doctora puede atender una urgencia cualquier día y a cualquier hora, aunque la agenda esté cerrada.
  const puedeUrgencia = puede(u.rol, "urgencias") && !reprogramar;
  const urgencia = puedeUrgencia && sp.urgencia === "1";
  const url = (f: string) => `/agenda/nuevo?fecha=${f}&profesional=${profesionalId ?? ""}&paciente=${pacienteSel}${servicioId ? `&servicio=${servicioId}` : ""}${reprogramar ? `&reprogramar=${reprogramar.id}` : ""}${urgencia ? "&urgencia=1" : ""}`;
  const botonUrgencia = puedeUrgencia && !urgencia && (
    <Link href={`${url(fecha)}&urgencia=1`} className="btn-ghost w-fit">
      Atender por urgencia
    </Link>
  );
  const libres = disp?.slots.filter((s) => s.estado === "libre").length ?? 0;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={reprogramar ? "Reprogramar cita" : urgencia ? "Atender por urgencia" : "Nuevo turno"} subtitle={urgencia ? `En ${sede.nombre}. Cualquier día y a cualquier hora, aunque la agenda esté cerrada.` : `En ${sede.nombre}. Sólo se ofrecen horas dentro del horario del profesional.`} />
      {reprogramar && (
        <Aviso>
          Vas a mover la cita de <b>{pacInicial?.nombre}</b> del {fmtFechaHora(reprogramar.inicio)}. Al reservar la nueva hora, la anterior queda libre y marcada como reprogramada.
        </Aviso>
      )}

      {/* Paso 1: elegir profesional y día (GET: no guarda nada) */}
      {/* key: al cambiar de día con las flechas, los campos deben mostrar el día nuevo */}
      <form key={`${fecha}-${profesionalId ?? ""}-${servicioId ?? ""}`} action="/agenda/nuevo" className="card flex flex-wrap items-end gap-4 p-5">
        <input type="hidden" name="paciente" value={pacienteSel} />
        {reprogramar && <input type="hidden" name="reprogramar" value={reprogramar.id} />}
        {urgencia && <input type="hidden" name="urgencia" value="1" />}
        <Field label="Profesional *">
          <select name="profesional" className="input min-w-64" defaultValue={profesionalId ?? ""} required>
            <option value="">Selecciona…</option>
            {pros.map(({ p, especialidad }) => (
              <option key={p.id} value={p.id}>
                {p.nombre} — {especialidad}
              </option>
            ))}
          </select>
        </Field>
        {svs.length > 0 && (
          <Field label="Servicio">
            <select name="servicio" className="input min-w-64" defaultValue={servicioId ?? ""}>
              {svs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Día *">
          <input type="date" name="fecha" min={hoy} defaultValue={fecha} className="input w-44" required />
        </Field>
        <button className="btn-primary">
          <Search size={15} /> {urgencia ? "Cambiar" : "Ver huecos"}
        </button>
      </form>

      {pro && disp && (
        <ActionForm action={crearTurno} className="card space-y-6 p-6">
          <input type="hidden" name="profesionalId" value={pro.p.id} />
          <input type="hidden" name="duracion" value={disp.duracion} />
          {reprogramar && <input type="hidden" name="reprogramar" value={reprogramar.id} />}
          {urgencia && <input type="hidden" name="urgencia" value="1" />}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="section-title">{pro.p.nombre}</h2>
              <p className="mt-1 text-sm text-muted first-letter:uppercase">
                {fmtDiaISO(fecha)} · {disp.duracion} min{urgencia ? "" : ` · ${libres} libres`}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-well p-1">
              {fecha > hoy && (
                <Link href={url(sumarDias(fecha, -1))} className="grid size-8 place-items-center rounded-full hover:bg-white" aria-label="Día anterior">
                  <ArrowLeft size={15} />
                </Link>
              )}
              <Link href={url(sumarDias(fecha, 1))} className="grid size-8 place-items-center rounded-full hover:bg-white" aria-label="Día siguiente">
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {urgencia ? (
            <div className="space-y-3">
              <Field label="Hora *" hint={disp.bloqueo ? `Ese día la agenda está cerrada (${disp.bloqueo.motivo}). Sólo se abre para esta cita.` : "Puede ser fuera del horario o encima de otra cita."}>
                <input type="datetime-local" name="inicio" defaultValue={`${fecha}T${hora ?? (fecha === hoy ? horaHHMM(new Date()) : "08:00")}`} min={`${hoy}T00:00`} className="input w-60" required />
              </Field>
              <Link href={url(fecha).replace("&urgencia=1", "")} className="inline-block text-sm font-semibold text-brand hover:underline">
                Volver a las horas normales
              </Link>
            </div>
          ) : disp.bloqueo ? (
            <div className="space-y-4">
              <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                <CalendarOff size={16} /> No se atiende este día: {disp.bloqueo.motivo}
              </p>
              {botonUrgencia}
            </div>
          ) : disp.slots.length === 0 ? (
            <Empty>
              {sinHorario?.dias.length ? (
                <>
                  Este día no atiende en {sede.nombre}. Aquí atiende: {sinHorario.dias.join(", ")}.
                  {sinHorario.fecha && (
                    <Link href={url(sinHorario.fecha)} className="btn-primary mx-auto mt-4 w-fit">
                      Ir al {fmtDiaISO(sinHorario.fecha)}
                    </Link>
                  )}
                </>
              ) : (
                <>
                  No tiene horario en {sede.nombre}.{sinHorario?.otrasSedes.length ? ` Atiende en ${sinHorario.otrasSedes.join(" y ")}: cambia de sede en el menú, o agrégale horario aquí.` : ""}
                  <Link href="/disponibilidad" className="mt-3 block font-semibold text-brand underline">
                    Configurar horario
                  </Link>
                </>
              )}
              {botonUrgencia && <div className="mt-4 flex justify-center">{botonUrgencia}</div>}
            </Empty>
          ) : (
            <fieldset>
              <legend className="label mb-3">Hora *</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {disp.slots.map((s) => (
                  <label
                    key={s.valor}
                    className={`relative cursor-pointer rounded-xl px-2 py-2.5 text-center text-sm font-semibold transition has-[:checked]:bg-brand has-[:checked]:text-white has-[:checked]:no-underline has-[:checked]: ${
                      s.estado === "libre"
                        ? "bg-white shadow-[var(--shadow-soft)] hover:text-brand"
                        : s.estado === "ocupado"
                          ? "bg-well text-faint line-through"
                          : "pointer-events-none bg-well text-faint opacity-50"
                    }`}
                    title={s.estado === "ocupado" ? "Ocupado: sólo como sobreturno" : s.estado === "pasado" ? "Ya pasó" : "Libre"}
                  >
                    <input type="radio" name="inicio" value={s.valor} disabled={s.estado === "pasado"} defaultChecked={s.estado === "libre" && s.hora === hora} className="sr-only" required />
                    {s.hora}
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">
                Tachado = ocupado. Para darlo igual (urgencia), elígelo y marca <b>sobreturno</b>: quedan{" "}
                {Math.max(0, disp.maxSobreturnos - disp.sobreturnosUsados)} de {disp.maxSobreturnos} ese día.
              </p>
              {botonUrgencia && <div className="mt-3">{botonUrgencia}</div>}
            </fieldset>
          )}

          {(urgencia || (!disp.bloqueo && disp.slots.length > 0)) && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Paciente *">
                  <BuscadorPaciente inicial={pacInicial} required />
                </Field>
                {svs.length > 0 ? (
                  <Field label="Servicio" hint="Lo que se cobrará en caja según el plan del paciente.">
                    <select name="servicioId" className="input" defaultValue={servicioId ?? ""}>
                      <option value="">Sin definir</option>
                      {svs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.codigo} · {s.nombre}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <div className="text-sm">
                    <p className="mb-1.5 font-semibold text-muted">Servicio</p>
                    <p className="text-muted">
                      Aún no hay servicios creados. Puedes reservar igual{" "}
                      {puede(u.rol, "convenios") ? (
                        <>
                          o{" "}
                          <Link href="/convenios/servicios" className="font-semibold text-brand hover:underline">
                            crearlos pegando tu lista de precios
                          </Link>
                          .
                        </>
                      ) : (
                        "y pedirle a la administración que los cree en Convenios y tarifas."
                      )}
                    </p>
                  </div>
                )}
              </div>
              {salas.length > 0 && (
                <Field label="Sala" hint="Si no eliges, se asigna una libre que sirva para el servicio.">
                  <select name="salaId" className="input" defaultValue="">
                    <option value="">Asignar automáticamente</option>
                    {salas.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Motivo">
                <input name="motivo" defaultValue={reprogramar?.motivo ?? ""} className="input" placeholder="Ej. control de manchas" />
              </Field>
              <Field label="Notas internas">
                <textarea name="notas" className="input" placeholder="Ej. traer exámenes de laboratorio" />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-4">
                {urgencia ? (
                  <span />
                ) : (
                  <label className="inline-flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" name="sobreturno" className="size-4 accent-[var(--color-brand)]" /> Es un sobreturno
                  </label>
                )}
                <SubmitButton>{reprogramar ? "Mover la cita" : urgencia ? "Guardar la urgencia" : "Reservar turno"}</SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      )}

      <p className="text-xs text-muted">¿El paciente no existe? Regístralo primero en Pacientes → Nuevo paciente.</p>
    </div>
  );
}

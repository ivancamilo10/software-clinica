import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CalendarOff, Search } from "lucide-react";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { listProfesionales } from "@/lib/queries";
import { pacientePorId } from "@/lib/buscar-actions";
import { BuscadorPaciente } from "@/components/buscador-paciente";
import { getDisponibilidad, proximoConHorario } from "@/lib/disponibilidad";
import { servicioPorDefecto, serviciosPara } from "@/lib/tarifas";
import { crearTurno } from "@/lib/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { fmtDiaISO, hoyISO, sumarDias } from "@/lib/fechas";

export const metadata: Metadata = { title: "Nuevo turno" };

export default async function NuevoTurnoPage({ searchParams }: PageProps<"/agenda/nuevo">) {
  await connection(); // la fecha de "hoy" se calcula por request
  await requerir("agendar");
  const sede = await requerirSede();
  const sp = await searchParams;
  const hoy = hoyISO();
  const fecha = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) && sp.fecha >= hoy ? sp.fecha : hoy;
  const pacienteSel = typeof sp.paciente === "string" ? sp.paciente : "";
  const [pacInicial, pros] = await Promise.all([pacientePorId(Number(pacienteSel)), listProfesionales({ soloActivos: true, sedeId: sede.id })]);
  // Si en la sede sólo atiende una persona, no hace falta elegirla.
  const profesionalId = Number(sp.profesional) || (pros.length === 1 ? pros[0].p.id : undefined);
  const pro = pros.find(({ p }) => p.id === profesionalId);
  const [disp, svs, svDefecto] = pro
    ? await Promise.all([getDisponibilidad(pro.p.id, sede.id, fecha), serviciosPara(pro.p.especialidadId), servicioPorDefecto(pro.p.especialidadId)])
    : [null, [], null];

  const sinHorario = pro && disp && !disp.bloqueo && disp.slots.length === 0 ? await proximoConHorario(pro.p.id, sede.id, fecha) : null;

  const url = (f: string) => `/agenda/nuevo?fecha=${f}&profesional=${profesionalId ?? ""}&paciente=${pacienteSel}`;
  const libres = disp?.slots.filter((s) => s.estado === "libre").length ?? 0;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Nuevo turno" subtitle={`Reserva una cita en ${sede.nombre}. Sólo se ofrecen huecos dentro del horario del profesional.`} />

      {/* Paso 1: elegir profesional y día (GET: no guarda nada) */}
      {/* key: al cambiar de día con las flechas, los campos deben mostrar el día nuevo */}
      <form key={`${fecha}-${profesionalId ?? ""}`} action="/agenda/nuevo" className="card flex flex-wrap items-end gap-4 p-5">
        <input type="hidden" name="paciente" value={pacienteSel} />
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
        <Field label="Día *">
          <input type="date" name="fecha" min={hoy} defaultValue={fecha} className="input w-44" required />
        </Field>
        <button className="btn-primary">
          <Search size={15} /> Ver huecos
        </button>
      </form>

      {pro && disp && (
        <ActionForm action={crearTurno} className="card space-y-6 p-6">
          <input type="hidden" name="profesionalId" value={pro.p.id} />
          <input type="hidden" name="duracion" value={disp.duracion} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="section-title">{pro.p.nombre}</h2>
              <p className="mt-1 text-sm text-muted first-letter:uppercase">
                {fmtDiaISO(fecha)} · turnos de {disp.duracion} min · {libres} libres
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

          {disp.bloqueo ? (
            <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              <CalendarOff size={16} /> No se atiende este día: {disp.bloqueo.motivo}
            </p>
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
            </Empty>
          ) : (
            <fieldset>
              <legend className="label mb-3">Hora *</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {disp.slots.map((s) => (
                  <label
                    key={s.valor}
                    className={`relative cursor-pointer rounded-xl px-2 py-2.5 text-center text-sm font-semibold transition has-[:checked]:bg-brand has-[:checked]:text-white has-[:checked]:no-underline has-[:checked]:shadow-[var(--shadow-brand)] ${
                      s.estado === "libre"
                        ? "bg-white shadow-[var(--shadow-soft)] hover:text-brand"
                        : s.estado === "ocupado"
                          ? "bg-well text-faint line-through"
                          : "pointer-events-none bg-well text-faint opacity-50"
                    }`}
                    title={s.estado === "ocupado" ? "Ocupado: sólo como sobreturno" : s.estado === "pasado" ? "Ya pasó" : "Libre"}
                  >
                    <input type="radio" name="inicio" value={s.valor} disabled={s.estado === "pasado"} className="sr-only" required />
                    {s.hora}
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">
                Tachado = ocupado. Para darlo igual (urgencia), elígelo y marca <b>sobreturno</b>: quedan{" "}
                {Math.max(0, disp.maxSobreturnos - disp.sobreturnosUsados)} de {disp.maxSobreturnos} ese día.
              </p>
            </fieldset>
          )}

          {!disp.bloqueo && disp.slots.length > 0 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Paciente *">
                  <BuscadorPaciente inicial={pacInicial} required />
                </Field>
                <Field label="Servicio" hint="Lo que se cobrará en caja según el plan del paciente.">
                  <select name="servicioId" className="input" defaultValue={svDefecto ?? ""}>
                    <option value="">Sin definir</option>
                    {svs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.codigo} · {s.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Motivo">
                <input name="motivo" className="input" placeholder="Ej. control de presión arterial" />
              </Field>
              <Field label="Notas internas">
                <textarea name="notas" className="input" placeholder="Ej. traer exámenes de laboratorio" />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" name="sobreturno" className="size-4 accent-[var(--color-brand)]" /> Es un sobreturno
                </label>
                <SubmitButton>Reservar turno</SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      )}

      <p className="text-xs text-muted">¿El paciente no existe? Regístralo primero en Pacientes → Nuevo paciente.</p>
    </div>
  );
}

import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CalendarDays, Check, DoorOpen, UserX, X } from "lucide-react";
import { getAgenda, listProfesionales } from "@/lib/queries";
import { AtenderBtn, EstadoBtn } from "@/components/turno-botones";
import { Avatar, Empty, EstadoBadge, LinkButton, PageHeader } from "@/components/ui";
import { fmtDiaISO, fmtHora, hoyISO, sumarDias } from "@/lib/fechas";
import type { EstadoTurno } from "@/db/schema";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { puede } from "@/lib/permisos";
import { VistaToggle } from "@/components/vista-toggle";
import { AgendaCuadricula } from "@/components/agenda-cuadricula";

export const metadata: Metadata = { title: "Agenda" };

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  await connection(); // la fecha de "hoy" se calcula por request
  const u = await requerir("agenda");
  const sede = await requerirSede();
  const sp = await searchParams;
  const fecha = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : hoyISO();
  // Un médico ve por defecto sólo su propia agenda ("Todos" usa profesional=todos).
  const profesionalId =
    typeof sp.profesional === "string" ? Number(sp.profesional) || undefined : u.rol === "medico" ? (u.profesionalId ?? undefined) : undefined;
  const lista = sp.vista === "lista";
  const puedeAgendar = puede(u.rol, "agendar");
  const puedeAtender = (proId: number) => puede(u.rol, "consultar") && u.profesionalId === proId;
  const [turnos, pros] = await Promise.all([getAgenda(fecha, sede.id, profesionalId), listProfesionales({ soloActivos: true, sedeId: sede.id })]);

  const q = (f: string, p?: number | "todos") => `/agenda?fecha=${f}${p ? `&profesional=${p}` : ""}${lista ? "&vista=lista" : ""}`;
  const columnas: { id: number; nombre: string; especialidad?: string }[] = pros.filter(({ p }) => !profesionalId || p.id === profesionalId).map(({ p, especialidad }) => ({ id: p.id, nombre: p.nombre, especialidad }));
  // Un profesional desactivado con citas ese día sigue apareciendo: sus turnos no se pueden perder de vista.
  for (const t of turnos) if (!columnas.some((c) => c.id === t.profesionalId)) columnas.push({ id: t.profesionalId, nombre: t.profesional });
  const resumen = (e: EstadoTurno) => turnos.filter((t) => t.estado === e).length;

  return (
    <div>
      <PageHeader
        title="Agenda"
        subtitle={`Turnos del día, sala de espera y estado de cada cita · ${sede.nombre}`}
        action={puedeAgendar && <LinkButton href={`/agenda/nuevo?fecha=${fecha}`}>Nuevo turno</LinkButton>}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <VistaToggle actual="dia" dia={fecha} semana={fecha} profesional={profesionalId} />
        <Link href={`/agenda?fecha=${fecha}${profesionalId ? `&profesional=${profesionalId}` : ""}${lista ? "" : "&vista=lista"}`} className="btn-ghost">
          {lista ? "Ver cuadrícula" : "Ver lista con acciones"}
        </Link>
        {/* Selector de fecha estilo píldora */}
        <div className="flex items-center gap-1 rounded-full bg-card p-1 border border-white shadow-[var(--shadow-soft)]">
          <Link
            href={q(sumarDias(fecha, -1), profesionalId)}
            className="grid size-8 place-items-center rounded-full hover:bg-well"
            aria-label="Día anterior"
          >
            <ArrowLeft size={15} strokeWidth={1.6} />
          </Link>
          <span className="min-w-48 px-2 text-center text-sm font-medium first-letter:uppercase">{fmtDiaISO(fecha)}</span>
          <Link
            href={q(sumarDias(fecha, 1), profesionalId)}
            className="grid size-8 place-items-center rounded-full hover:bg-well"
            aria-label="Día siguiente"
          >
            <ArrowRight size={15} strokeWidth={1.6} />
          </Link>
        </div>
        {fecha !== hoyISO() && (
          <Link href={q(hoyISO(), profesionalId)} className="btn-ghost">
            <CalendarDays size={15} strokeWidth={1.6} /> Hoy
          </Link>
        )}
        <form action="/agenda" className="flex items-center gap-2">
          <input type="hidden" name="profesional" value={profesionalId ?? ""} />
          {lista && <input type="hidden" name="vista" value="lista" />}
          <input type="date" name="fecha" defaultValue={fecha} className="input h-10 w-40" aria-label="Ir a fecha" />
          <button className="btn-ghost">Ir</button>
        </form>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <Link
          href={q(fecha, "todos")}
          className={`pill px-3.5 py-2 text-xs ${!profesionalId ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}
        >
          Todos
        </Link>
        {pros.map(({ p }) => (
          <Link
            key={p.id}
            href={q(fecha, p.id)}
            className={`pill px-3.5 py-2 text-xs ${profesionalId === p.id ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}
          >
            {p.nombre}
          </Link>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(["pendiente", "confirmado", "en_sala", "atendido", "ausente"] as EstadoTurno[]).map((e) => (
          <div key={e} className="card flex items-center justify-between p-3">
            <EstadoBadge estado={e} />
            <span className="text-lg font-bold">{resumen(e)}</span>
          </div>
        ))}
      </div>

      {!lista && <AgendaCuadricula turnos={turnos} columnas={columnas} />}
      {lista && <section className="card p-2">
        {turnos.length === 0 && <Empty>No hay turnos para este día.</Empty>}
        <ul className="divide-y divide-line/60">
          {turnos.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-4 px-3 py-3">
              <div className="w-14 text-center">
                <p className="text-base font-bold tabular-nums">{fmtHora(t.inicio)}</p>
                <p className="text-[11px] text-muted">{t.duracion} min</p>
              </div>
              <Avatar name={t.paciente} />
              <div className="min-w-48 flex-1">
                <Link href={`/pacientes/${t.pacienteId}`} className="text-sm font-semibold hover:text-brand">
                  {t.paciente}
                </Link>
                <p className="text-xs text-muted">
                  {t.motivo ?? "Consulta"} · {t.profesional}
                  {t.sobreturno && <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-danger">SOBRETURNO</span>}
                  {t.packVendidoId && (
                    <Link href={`/packs/${t.packVendidoId}`} className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700" title="Sesión de un paquete prepagado: no se cobra">
                      PAQUETE
                    </Link>
                  )}
                  {t.origen === "portal" && (
                    <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand" title="Reservado por el paciente en el portal web">
                      WEB
                    </span>
                  )}
                </p>
              </div>
              <EstadoBadge estado={t.estado} />
              <div className="flex flex-wrap items-center gap-1.5">
                {t.estado === "pendiente" && <EstadoBtn id={t.id} estado="confirmado" label="Confirmar" icon={<Check size={14} />} />}
                {(t.estado === "pendiente" || t.estado === "confirmado") && (
                  <EstadoBtn id={t.id} estado="en_sala" label="Llegó" icon={<DoorOpen size={14} />} />
                )}
                {puedeAtender(t.profesionalId) && t.estado !== "atendido" && t.estado !== "cancelado" && !t.tieneConsulta && (
                  <AtenderBtn pacienteId={t.pacienteId} turnoId={t.id} profesionalId={t.profesionalId} />
                )}
                {(t.estado === "pendiente" || t.estado === "confirmado") && (
                  <>
                    <EstadoBtn id={t.id} estado="ausente" label="Ausente" icon={<UserX size={14} />} subtle />
                    <EstadoBtn id={t.id} estado="cancelado" label="Cancelar" icon={<X size={14} />} subtle />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}

import Link from "next/link";
import { ArrowRight, Check, DoorOpen, UserPlus, CalendarPlus } from "lucide-react";
import { getPanel } from "@/lib/queries";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { puede } from "@/lib/permisos";
import { Avatar, Empty, EstadoBadge } from "@/components/ui";
import { AtenderBtn, EstadoBtn } from "@/components/turno-botones";
import { fmtDiaISO, fmtHora, fmtMoneda } from "@/lib/fechas";

export default async function PanelPage() {
  const u = await requerir("panel");
  const sede = await requerirSede();
  const verCaja = puede(u.rol, "caja");
  const soloMios = u.rol === "medico" && !!u.profesionalId;
  const d = await getPanel(sede.id, { profesionalId: soloMios ? (u.profesionalId ?? undefined) : undefined, conCaja: verCaja });

  const operaAgenda = puede(u.rol, "agenda");
  const atendidos = d.turnosHoy.filter((t) => t.estado === "atendido").length;
  const enSala = d.turnosHoy.filter((t) => t.estado === "en_sala");
  const pendientes = d.turnosHoy.filter((t) => t.estado === "pendiente" || t.estado === "confirmado").length;
  // El siguiente a atender: primero quien ya llegó, si no, el próximo turno sin atender.
  const siguiente = enSala[0] ?? d.turnosHoy.find((t) => t.estado === "pendiente" || t.estado === "confirmado");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">¡Hola, {nombreCorto(u.nombre)}!</h1>
          <p className="mt-1 text-sm text-muted first-letter:uppercase">
            {fmtDiaISO(d.hoy)} · {sede.nombre}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puede(u.rol, "editarPaciente") && (
            <Link href="/pacientes/nuevo" className="btn-ghost">
              <UserPlus size={15} strokeWidth={1.7} /> Nuevo paciente
            </Link>
          )}
          {puede(u.rol, "agendar") && (
            <Link href="/agenda/nuevo" className="btn-primary">
              <CalendarPlus size={16} strokeWidth={1.7} /> Nuevo turno
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato href="/agenda" k={soloMios ? "Mis turnos hoy" : "Turnos hoy"} v={d.turnosHoy.length} sub={`${atendidos} atendido${atendidos === 1 ? "" : "s"} · ${pendientes} por atender`} />
        <Dato k="En sala de espera" v={enSala.length} sub={enSala.length ? "esperando" : "nadie esperando"} fuerte={enSala.length > 0} />
        {verCaja ? (
          <Dato href="/caja" k="Cobrado este mes" v={fmtMoneda(d.cobradoMes)} sub={d.pendienteMes ? `${fmtMoneda(d.pendienteMes)} pendiente` : "sin pendientes"} />
        ) : (
          <Dato href="/pacientes" k="Pacientes" v={d.totalPacientes} sub="registrados" />
        )}
        <Dato k="Asistencia (30 días)" v={`${d.tasaAsistencia}%`} sub={`${100 - d.tasaAsistencia}% ausentes`} />
      </div>

      {siguiente && (
        <section className="card flex flex-wrap items-center gap-4 border-l-4 border-brand p-4 sm:p-5">
          <Avatar name={siguiente.paciente} size="lg" />
          <div className="min-w-48 flex-1">
            <p className="label">{siguiente.estado === "en_sala" ? "Ya llegó — siguiente en atender" : "Siguiente turno"}</p>
            <Link href={`/pacientes/${siguiente.pacienteId}`} className="block truncate text-xl font-semibold hover:text-brand">
              {siguiente.paciente}
            </Link>
            <p className="text-sm text-muted">
              {fmtHora(siguiente.inicio)} · {siguiente.motivo ?? "Consulta"}
              {!soloMios && ` · ${siguiente.profesional}`}
            </p>
          </div>
          {puede(u.rol, "consultar") && u.profesionalId === siguiente.profesionalId && !siguiente.tieneConsulta ? (
            <AtenderBtn pacienteId={siguiente.pacienteId} turnoId={siguiente.id} profesionalId={siguiente.profesionalId} />
          ) : (
            <Link href={`/pacientes/${siguiente.pacienteId}`} className="btn-ghost">
              Abrir ficha
            </Link>
          )}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="section-title">{soloMios ? "Mi agenda de hoy" : "Agenda de hoy"}</h2>
          <Link href="/agenda" className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
            Ver agenda completa <ArrowRight size={13} />
          </Link>
        </div>
        <div className="card p-2">
          {d.turnosHoy.length === 0 && <Empty>No hay turnos para hoy.</Empty>}
          <ul className="divide-y divide-line/60">
            {d.turnosHoy.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3">
                <span className="w-12 text-sm font-bold tabular-nums">{fmtHora(t.inicio)}</span>
                <Avatar name={t.paciente} size="sm" />
                <div className="min-w-44 flex-1">
                  <Link href={`/pacientes/${t.pacienteId}`} className="text-sm font-semibold hover:text-brand">
                    {t.paciente}
                  </Link>
                  <p className="text-xs text-muted">
                    {t.motivo ?? "Consulta"}
                    {!soloMios && ` · ${t.profesional}`}
                    {t.sobreturno && <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-danger">SOBRETURNO</span>}
                  </p>
                </div>
                <EstadoBadge estado={t.estado} />
                <div className="flex items-center gap-1.5">
                  {operaAgenda && t.estado === "pendiente" && <EstadoBtn id={t.id} estado="confirmado" label="Confirmar" icon={<Check size={14} />} />}
                  {operaAgenda && (t.estado === "pendiente" || t.estado === "confirmado") && <EstadoBtn id={t.id} estado="en_sala" label="Llegó" icon={<DoorOpen size={14} />} />}
                  {puede(u.rol, "consultar") && u.profesionalId === t.profesionalId && t.estado !== "atendido" && t.estado !== "cancelado" && t.estado !== "ausente" && !t.tieneConsulta && (
                    <AtenderBtn pacienteId={t.pacienteId} turnoId={t.id} profesionalId={t.profesionalId} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {d.profesionales.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Profesionales de la sede</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {d.profesionales.map((p) => (
              <Link key={p.id} href={`/agenda?profesional=${p.id}`} className="card card-hover flex items-center gap-3 p-3">
                <Avatar name={p.nombre} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{p.nombre}</span>
                  <span className="block truncate text-[11px] text-muted">{p.especialidad}</span>
                </span>
                <span className="pill bg-well text-ink">{d.turnosHoy.filter((t) => t.profesionalId === p.id).length} hoy</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Dato({ k, v, sub, href, fuerte }: { k: string; v: React.ReactNode; sub: string; href?: string; fuerte?: boolean }) {
  const cuerpo = (
    <div className={`card h-full p-4 ${href ? "card-hover" : ""} ${fuerte ? "ring-2 ring-brand/30" : ""}`}>
      <p className="label">{k}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{v}</p>
      <p className="text-xs text-muted">{sub}</p>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl">
      {cuerpo}
    </Link>
  ) : (
    cuerpo
  );
}

/** "Dra. Rania Salem" → "Dra. Rania"; "Recepción" → "Recepción". */
function nombreCorto(n: string) {
  const partes = n.split(" ");
  return /^Dra?\.$/.test(partes[0]) ? partes.slice(0, 2).join(" ") : partes[0];
}

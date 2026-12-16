import Link from "next/link";
import { CalendarCheck, HeartPulse, UsersRound, Wallet, ArrowRight, Clock } from "lucide-react";
import { getPanel } from "@/lib/queries";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { puede } from "@/lib/permisos";
import { Avatar, EstadoBadge, StatCard, Empty } from "@/components/ui";
import { Capsules, Ring, Ticks, Wave } from "@/components/ui/charts";
import { fmtDiaISO, fmtFechaLarga, fmtHora, fmtMoneda } from "@/lib/fechas";

export default async function PanelPage() {
  const u = await requerir("panel");
  const sede = await requerirSede();
  const d = await getPanel(sede.id);
  const verCaja = puede(u.rol, "caja");
  const atendidosHoy = d.turnosHoy.filter((t) => t.estado === "atendido").length;
  const enSala = d.turnosHoy.filter((t) => t.estado === "en_sala").length;
  const horaActual = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", hour: "numeric", hour12: false }).format(new Date()));

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-8">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">¡Hola, {nombreCorto(u.nombre)}!</h1>
          <p className="mt-1 text-sm text-muted first-letter:uppercase">
            {fmtDiaISO(d.hoy)} · {sede.nombre}
          </p>
        </div>

        <section className="space-y-4">
          <h2 className="section-title">Panel</h2>
          <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
            <StatCard
              href="/agenda"
              icon={CalendarCheck}
              label="Turnos de hoy"
              value={`${atendidosHoy} atendidos`}
              tone="brand"
              chart={<Ticks data={d.serie14} />}
              chip={d.turnosHoy.length}
              chipSub="hoy"
              chipTone="brand"
            />
            <StatCard
              href="/pacientes"
              icon={UsersRound}
              label="Pacientes"
              value="Registrados"
              chart={<Wave data={d.serie14} className="h-full w-full" dot />}
              chip={d.totalPacientes}
              chipSub="total"
            />
            {verCaja && (
              <StatCard
                href="/caja"
                icon={Wallet}
                label="Cobrado este mes"
                value={fmtMoneda(d.cobradoMes)}
                tone="brand"
                chart={<Wave data={d.ingresosSerie.length > 1 ? d.ingresosSerie : [0, 0]} className="h-full w-full" />}
                chip={d.pendienteMes ? `${Math.round(d.pendienteMes / 1000)}k` : "0"}
                chipSub="pend."
                chipTone="brand"
              />
            )}
            <StatCard
              icon={HeartPulse}
              label="Asistencia (30 días)"
              value={`${d.tasaAsistencia}%`}
              chart={
                <div className="flex h-full items-center">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${d.tasaAsistencia}%` }} />
                  </div>
                </div>
              }
              chip={`${100 - d.tasaAsistencia}%`}
              chipSub="ausentes"
            />
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Ocupación por hora</h2>
          <div className="card relative p-6">
            <div className="pointer-events-none absolute inset-x-0 top-5 text-center">
              <p className="text-4xl font-semibold">{d.turnosHoy.length}</p>
              <p className="text-sm text-muted">turnos hoy</p>
            </div>
            <div className="pt-16">
              <Capsules
                yTicks={[0, 1, 2, 3]}
                columns={d.ocupacion.map((o) => ({
                  min: o.min,
                  max: Math.max(o.max, o.min + 0.3),
                  highlight: o.hoy > 0 || o.hora === horaActual,
                  title: `${o.hora}:00 — hoy ${o.hoy}, rango 14 días ${o.min}–${o.max}`,
                }))}
                xLabels={["8:00", "10:00", "12:00", "14:00", "16:00"]}
              />
            </div>
            <p className="mt-4 text-xs text-muted">
              Cada cápsula es el rango de turnos por hora en los últimos 14 días. En azul: horas con turnos hoy.
            </p>
          </div>
        </section>
      </div>

      {/* Columna derecha: "Mi agenda" + panel destacado */}
      <aside className="space-y-6">
        <div className="card relative overflow-hidden p-6">
          <div className="absolute -right-16 -top-16 size-64 rounded-full border-[18px] border-white/80 bg-well" aria-hidden />
          <div className="absolute -right-4 -top-4 size-40 rounded-full bg-white/70" aria-hidden />
          <div className="relative">
            <span className="icon-tile" data-tone="brand">
              <Clock size={18} strokeWidth={1.6} />
            </span>
            <p className="label mt-5">Próximo turno</p>
            {d.proximo ? (
              <>
                <p className="mt-1 text-2xl font-semibold">{fmtHora(d.proximo.inicio)}</p>
                <p className="text-xs capitalize text-muted">{fmtFechaLarga(d.proximo.inicio)}</p>
                <Link href={`/pacientes/${d.proximo.pacienteId}`} className="mt-4 flex items-center gap-3 rounded-xl bg-white p-2 hover:text-brand">
                  <Avatar name={d.proximo.paciente} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{d.proximo.paciente}</span>
                    <span className="block truncate text-xs text-muted">{d.proximo.profesional}</span>
                  </span>
                </Link>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">No hay turnos próximos.</p>
            )}
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-white p-3">
              <Ring value={d.tasaAsistencia} />
              <div>
                <p className="label">En sala de espera</p>
                <p className="text-sm font-bold">
                  {enSala} paciente{enSala === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="section-title">Agenda de hoy</h2>
          <div className="card space-y-1 p-2">
            {d.turnosHoy.length === 0 && <Empty>Sin turnos para hoy.</Empty>}
            {d.turnosHoy.slice(0, 7).map((t) => (
              <Link key={t.id} href={`/pacientes/${t.pacienteId}`} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white">
                <span className="w-11 text-xs font-bold tabular-nums">{fmtHora(t.inicio)}</span>
                <Avatar name={t.paciente} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{t.paciente}</span>
                  <span className="block truncate text-[11px] text-muted">{t.profesional}</span>
                </span>
                <EstadoBadge estado={t.estado} />
              </Link>
            ))}
            <Link href="/agenda" className="btn-primary mt-2 w-full">
              Ver agenda completa <ArrowRight size={16} strokeWidth={1.8} />
            </Link>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="section-title">Profesionales</h2>
          <div className="card space-y-1 p-2">
            {d.profesionales.map((p) => (
              <Link
                key={p.id}
                href={`/agenda?profesional=${p.id}`}
                className="flex items-center gap-3 rounded-xl bg-well/60 p-2 transition hover:bg-white"
              >
                <Avatar name={p.nombre} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{p.nombre}</span>
                  <span className="block truncate text-[11px] text-muted">{p.especialidad}</span>
                </span>
                <span className="pill bg-white text-ink">{p.hoy} hoy</span>
              </Link>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}

/** "Dra. Rania Salem" → "Dra. Rania"; "Recepción" → "Recepción". */
function nombreCorto(n: string) {
  const partes = n.split(" ");
  return /^Dra?\.$/.test(partes[0]) ? partes.slice(0, 2).join(" ") : partes[0];
}

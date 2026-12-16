import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { listProfesionales } from "@/lib/queries";
import { getSemana } from "@/lib/disponibilidad";
import { LinkButton, PageHeader } from "@/components/ui";
import { VistaToggle } from "@/components/vista-toggle";
import { puede } from "@/lib/permisos";
import { aMinutos, DIAS_CORTOS, diaSemana, horaHHMM, hoyISO, lunesDe, sumarDias } from "@/lib/fechas";
import type { EstadoTurno } from "@/db/schema";

export const metadata: Metadata = { title: "Agenda semanal" };

const PX_HORA = 56;
const TONO: Record<EstadoTurno, string> = {
  pendiente: "border-amber-400 bg-amber-50 text-amber-900",
  confirmado: "border-brand bg-brand-50 text-ink",
  en_sala: "border-violet-500 bg-violet-50 text-violet-900",
  atendido: "border-emerald-500 bg-emerald-50 text-emerald-900",
  ausente: "border-rose-400 bg-rose-50 text-rose-900",
  cancelado: "border-line bg-well text-faint",
};

/** Reparte turnos que se superponen en "carriles" lado a lado (cuando se ven varios profesionales). */
function carriles<T extends { ini: number; fin: number }>(items: T[]) {
  const finCarril: number[] = [];
  const conCarril = items.map((it) => {
    let c = finCarril.findIndex((f) => f <= it.ini);
    if (c === -1) c = finCarril.push(0) - 1;
    finCarril[c] = it.fin;
    return { ...it, carril: c };
  });
  return { items: conCarril, total: Math.max(1, finCarril.length) };
}

/** Une franjas que se tocan o se cruzan (varios profesionales) en una sola banda. */
function unir(franjas: { desde: string; hasta: string }[]) {
  const orden = franjas.map((f) => [aMinutos(f.desde), aMinutos(f.hasta)] as const).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of orden) {
    const ult = out.at(-1);
    if (ult && a <= ult[1]) ult[1] = Math.max(ult[1], b);
    else out.push([a, b]);
  }
  return out;
}

export default async function SemanaPage({ searchParams }: PageProps<"/agenda/semana">) {
  await connection();
  const u = await requerir("agenda");
  const sede = await requerirSede();
  const sp = await searchParams;
  const base = typeof sp.semana === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : hoyISO();
  const lunes = lunesDe(base);
  const profesionalId =
    typeof sp.profesional === "string" ? Number(sp.profesional) || undefined : u.rol === "medico" ? (u.profesionalId ?? undefined) : undefined;

  const [{ dias }, pros] = await Promise.all([getSemana(lunes, sede.id, profesionalId), listProfesionales({ soloActivos: true, sedeId: sede.id })]);

  // Rango de horas visible: de la primera franja/turno a la última (mínimo 7–19).
  const minutos = dias.flatMap((d) => [
    ...d.franjas.flatMap((f) => [aMinutos(f.desde), aMinutos(f.hasta)]),
    ...d.turnos.flatMap((t) => [aMinutos(horaHHMM(t.inicio)), aMinutos(horaHHMM(t.inicio)) + t.duracion]),
  ]);
  const h0 = Math.min(7, ...minutos.map((m) => Math.floor(m / 60)));
  const h1 = Math.max(19, ...minutos.map((m) => Math.ceil(m / 60)));
  const horas = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const y = (min: number) => ((min - h0 * 60) / 60) * PX_HORA;

  const q = (semana: string, p?: number | "todos") => `/agenda/semana?semana=${semana}${p ? `&profesional=${p}` : ""}`;
  const hoy = hoyISO();
  const rango = `${new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${lunes}T12:00:00Z`))} – ${new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${sumarDias(lunes, 6)}T12:00:00Z`))}`;

  return (
    <div>
      <PageHeader
        title="Agenda semanal"
        subtitle={`Horario de atención (franjas blancas), turnos y días bloqueados · ${sede.nombre}`}
        action={puede(u.rol, "agendar") && <LinkButton href={`/agenda/nuevo?fecha=${lunes >= hoy ? lunes : hoy}${profesionalId ? `&profesional=${profesionalId}` : ""}`}>Nuevo turno</LinkButton>}
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <VistaToggle actual="semana" dia={lunes >= hoy || sumarDias(lunes, 6) < hoy ? lunes : hoy} semana={lunes} profesional={profesionalId} />
        <div className="flex items-center gap-1 rounded-full bg-card p-1 border border-white shadow-[var(--shadow-soft)]">
          <Link href={q(sumarDias(lunes, -7), profesionalId)} className="grid size-8 place-items-center rounded-full hover:bg-well" aria-label="Semana anterior">
            <ArrowLeft size={15} strokeWidth={1.6} />
          </Link>
          <span className="min-w-48 px-2 text-center text-sm font-medium">{rango}</span>
          <Link href={q(sumarDias(lunes, 7), profesionalId)} className="grid size-8 place-items-center rounded-full hover:bg-well" aria-label="Semana siguiente">
            <ArrowRight size={15} strokeWidth={1.6} />
          </Link>
        </div>
        {lunes !== lunesDe(hoy) && (
          <Link href={q(hoy, profesionalId)} className="btn-ghost">
            <CalendarDays size={15} strokeWidth={1.6} /> Esta semana
          </Link>
        )}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <Link
          href={q(lunes, "todos")}
          className={`pill px-3.5 py-2 text-xs ${!profesionalId ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}
        >
          Todos
        </Link>
        {pros.map(({ p }) => (
          <Link
            key={p.id}
            href={q(lunes, p.id)}
            className={`pill px-3.5 py-2 text-xs ${profesionalId === p.id ? "bg-brand text-white" : "bg-card text-ink shadow-[var(--shadow-soft)]"}`}
          >
            {p.nombre}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto p-3">
        <div className="grid min-w-[860px] grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-x-1.5">
          {/* Encabezados */}
          <div />
          {dias.map((d) => {
            const feriado = d.bloqueos.find(({ b }) => b.tipo !== "licencia");
            return (
              <Link
                key={d.fecha}
                href={`/agenda?fecha=${d.fecha}${profesionalId ? `&profesional=${profesionalId}` : ""}`}
                className={`mb-2 rounded-xl px-2 py-2 text-center transition hover:bg-well ${d.fecha === hoy ? "bg-brand text-white hover:bg-brand-600" : ""}`}
              >
                <p className={`text-[11px] font-semibold ${d.fecha === hoy ? "text-white/80" : "text-muted"}`}>{DIAS_CORTOS[diaSemana(d.fecha)]}</p>
                <p className="text-lg font-bold leading-tight">{Number(d.fecha.slice(8))}</p>
                <p className={`truncate text-[10px] ${d.fecha === hoy ? "text-white/80" : "text-muted"}`}>
                  {feriado ? feriado.b.motivo.replace(/^Festivo: /, "") : `${d.turnos.length} turnos`}
                </p>
              </Link>
            );
          })}

          {/* Columna de horas */}
          <div className="relative" style={{ height: horas.length * PX_HORA }}>
            {horas.map((h) => (
              <span key={h} className="absolute right-1 -translate-y-1/2 text-[10px] tabular-nums text-faint" style={{ top: y(h * 60) }}>
                {String(h).padStart(2, "0")}:00
              </span>
            ))}
          </div>

          {/* Días */}
          {dias.map((d) => {
            const cerrado = d.bloqueos.find(({ b }) => b.tipo !== "licencia");
            const licencias = d.bloqueos.filter(({ b }) => b.tipo === "licencia");
            const { items, total } = carriles(
              d.turnos.map((t) => {
                const ini = aMinutos(horaHHMM(t.inicio));
                return { t, ini, fin: ini + t.duracion };
              }),
            );
            return (
              <div key={d.fecha} className="relative rounded-xl bg-well/60" style={{ height: horas.length * PX_HORA }}>
                {horas.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-line/50" style={{ top: y(h * 60) }} />
                ))}
                {/* Horario de atención */}
                {unir(d.franjas).map(([a, b]) => (
                  <div key={a} className="absolute inset-x-0 rounded-lg bg-white ring-1 ring-inset ring-brand/20" style={{ top: y(a), height: y(b) - y(a) }} />
                ))}
                {/* Día bloqueado */}
                {cerrado && (
                  <div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-[repeating-linear-gradient(135deg,rgb(244_63_94/0.08)_0_8px,transparent_8px_16px)] p-2 text-center text-[11px] font-semibold text-rose-700">
                    {cerrado.b.motivo}
                  </div>
                )}
                {licencias.map(({ b, profesional }) => (
                  <p key={b.id} className="absolute inset-x-1 top-1 z-10 truncate rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                    Licencia: {profesional}
                  </p>
                ))}
                {/* Turnos */}
                {items.map(({ t, ini, fin, carril }) => (
                  <Link
                    key={t.id}
                    href={`/pacientes/${t.pacienteId}`}
                    title={`${horaHHMM(t.inicio)} · ${t.paciente} · ${t.profesional}${t.sobreturno ? " · sobreturno" : ""}`}
                    className={`absolute z-20 overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-[10px] leading-tight shadow-[var(--shadow-soft)] transition hover:z-30 hover:shadow-[var(--shadow-float)] ${TONO[t.estado]}`}
                    style={{
                      top: y(ini) + 1,
                      height: Math.max(18, y(fin) - y(ini) - 2),
                      left: `calc(${(carril / total) * 100}% + 2px)`,
                      width: `calc(${100 / total}% - 4px)`,
                    }}
                  >
                    <span className="font-bold tabular-nums">{horaHHMM(t.inicio)}</span> {t.sobreturno && <span className="font-bold text-danger">+</span>}
                    <span className="block truncate font-medium">{t.paciente}</span>
                    {!profesionalId && <span className="block truncate opacity-70">{t.profesional}</span>}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

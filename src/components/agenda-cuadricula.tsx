import Link from "next/link";
import type { EstadoTurno } from "@/db/schema";
import { ESTADOS } from "@/components/ui";
import { rotuloSobreturno } from "@/lib/urgencias";
import { aMinutos, deMinutos, fmtHora } from "@/lib/fechas";

type TurnoCuadricula = {
  id: number;
  inicio: Date;
  duracion: number;
  estado: EstadoTurno;
  motivo: string | null;
  sobreturno: boolean;
  pacienteId: number;
  paciente: string;
  columnaId: number;
  sinPago: boolean;
  sala?: string | null;
  servicio?: string | null;
};

const PX_POR_15 = 30;

export function MarcaSinPago() {
  return (
    <span role="img" aria-label="Sin pago registrado" title="Sin pago registrado" className="inline-grid size-4 shrink-0 place-items-center rounded-full bg-danger text-[11px] font-bold leading-none text-white">
      !
    </span>
  );
}

export function LeyendaAgenda() {
  return (
    <p aria-label="Leyenda de la agenda" className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
      {(["pendiente", "confirmado", "en_sala", "en_atencion", "atendido", "ausente"] as const).map((estado) => (
        <span key={estado} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: ESTADOS[estado].color }} />
          {ESTADOS[estado].label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <MarcaSinPago />
        Sin pago
      </span>
    </p>
  );
}

/** Agenda del día en columnas (por profesional o por sala), con eje de horas cada 15 minutos. `ahora`: minuto actual, si es hoy. */
export function AgendaCuadricula({ turnos, columnas, ahora }: { ahora?: number; turnos: TurnoCuadricula[]; columnas: { id: number; nombre: string; especialidad?: string }[] }) {
  const mins = turnos.map((t) => ({ t, ini: aMinutos(fmtHora(t.inicio)) }));
  const desde = Math.floor(Math.min(8 * 60, ...mins.map((m) => m.ini)) / 60) * 60;
  const hasta = Math.ceil(Math.max(19 * 60, ...mins.map((m) => m.ini + m.t.duracion)) / 60) * 60;
  const filas = (hasta - desde) / 15;
  const alto = filas * PX_POR_15;
  const marcas = Array.from({ length: filas }, (_, i) => desde + i * 15);

  return (
    <section className="card overflow-x-auto p-0" aria-label="Citas del día por columnas">
      <div className="min-w-fit" style={{ minWidth: 64 + columnas.length * 220 }}>
        {/* Encabezados */}
        <div className="sticky top-0 z-20 grid border-b border-line bg-card" style={{ gridTemplateColumns: `64px repeat(${columnas.length}, minmax(200px, 1fr))` }}>
          <div />
          {columnas.map((c) => (
            <div key={c.id} className="border-l border-line px-3 py-3 text-center">
              <p className="truncate text-sm font-bold">{c.nombre}</p>
              {c.especialidad && <p className="truncate text-[11px] text-muted">{c.especialidad}</p>}
            </div>
          ))}
        </div>

        <div className="grid" style={{ gridTemplateColumns: `64px repeat(${columnas.length}, minmax(200px, 1fr))` }}>
          {/* Eje de horas */}
          <div className="relative" style={{ height: alto }}>
            {marcas.map((m, i) => (
              <span key={m} className={`absolute right-2 -translate-y-1/2 text-[11px] tabular-nums ${m % 60 === 0 ? "font-semibold text-ink" : "text-faint"}`} style={{ top: i * PX_POR_15 + (i === 0 ? 8 : 0) }}>
                {m % 30 === 0 ? deMinutos(m) : ""}
              </span>
            ))}
          </div>

          {columnas.map((c) => (
            <div key={c.id} className="relative border-l border-line" style={{ height: alto }}>
              {marcas.map((m, i) => (
                <div key={m} className={`absolute inset-x-0 border-t ${m % 60 === 0 ? "border-line" : "border-line/50"}`} style={{ top: i * PX_POR_15 }} />
              ))}
              {ahora !== undefined && ahora > desde && ahora < hasta && <div className="absolute inset-x-0 z-10 border-t-2 border-acento" style={{ top: ((ahora - desde) / 15) * PX_POR_15 }} aria-hidden />}
              {mins
                .filter((m) => m.t.columnaId === c.id)
                .map(({ t, ini }) => {
                  const top = ((ini - desde) / 15) * PX_POR_15;
                  const h = Math.max(PX_POR_15, (t.duracion / 15) * PX_POR_15) - 2;
                  return (
                    <Link
                      key={t.id}
                      href={`/pacientes/${t.pacienteId}`}
                      title={`${fmtHora(t.inicio)} · ${t.paciente} · ${ESTADOS[t.estado].label}${t.motivo ? ` · ${t.motivo}` : ""}`}
                      className={`absolute inset-x-1.5 overflow-hidden rounded-md border-l-4 px-2 py-0.5 text-[13px] leading-snug text-ink transition-colors hover:z-10 hover:outline-2 hover:outline-brand ${t.estado === "cancelado" || t.estado === "reprogramado" ? "line-through opacity-60" : ""}`}
                      style={{ top: top + 1, height: h, borderColor: ESTADOS[t.estado].color, background: `color-mix(in srgb, ${ESTADOS[t.estado].color} 36%, white)` }}
                    >
                      <span className="block truncate font-semibold">
                        {fmtHora(t.inicio)} · {t.paciente} {t.sinPago && <MarcaSinPago />}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {ESTADOS[t.estado].label}
                        {t.sobreturno ? `, ${rotuloSobreturno(t.motivo).toLowerCase()}` : ""}
                        {t.servicio ?? t.motivo ? `, ${t.servicio ?? t.motivo}` : ""}
                        {t.sala ? ` (${t.sala})` : ""}
                      </span>
                    </Link>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

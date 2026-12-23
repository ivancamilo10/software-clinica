import Link from "next/link";
import type { EstadoTurno } from "@/db/schema";
import { ESTADOS } from "@/components/ui";
import { aMinutos, horaHHMM } from "@/lib/fechas";

type Cita = { id: number; inicio: Date; duracion: number; estado: EstadoTurno; paciente: string; pacienteId: number };

const C = 200; // centro del dibujo
const rad = (g: number) => ((g - 90) * Math.PI) / 180;
const punto = (r: number, g: number) => [+(C + r * Math.cos(rad(g))).toFixed(2), +(C + r * Math.sin(rad(g))).toFixed(2)] as const;
/** Doce horas dan una vuelta: cada cita queda donde estaría la aguja de un reloj. */
const angulo = (min: number) => (min / 720) * 360;

function arco(r: number, desde: number, hasta: number) {
  const [x0, y0] = punto(r, desde);
  const [x1, y1] = punto(r, hasta);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${hasta - desde > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/**
 * El día visto por la lente de un dermatoscopio: el aro graduado es un reloj de 12 horas (7 a. m. a 7 p. m.), cada arco es una
 * cita con el color de su estado y la aguja dorada marca la hora actual. En el centro, a quién sigue atender.
 */
export function LenteDia({ citas, ahora, children }: { citas: Cita[]; ahora: Date; children: React.ReactNode }) {
  const min = aMinutos(horaHHMM(ahora));
  const enJornada = min >= 7 * 60 && min < 19 * 60;
  const activas = citas.filter((c) => c.estado !== "cancelado" && c.estado !== "reprogramado");
  const estados = [...new Set(activas.map((c) => c.estado))];
  return (
    <figure className="mx-auto w-full max-w-[440px]">
      <div className="relative aspect-square">
        <svg viewBox="0 0 400 400" className="absolute inset-0 size-full" role="img" aria-label={`Reloj del día con ${activas.length} citas. El detalle está en la lista de abajo.`}>
          <circle cx={C} cy={C} r={196} fill="var(--color-card)" stroke="var(--color-line)" />
          {/* Escala del dermatoscopio: una marca cada 10 minutos, larga en cada hora */}
          {Array.from({ length: 72 }, (_, i) => {
            const g = i * 5;
            const hora = i % 6 === 0;
            const [x0, y0] = punto(193, g);
            const [x1, y1] = punto(hora ? 181 : 188, g);
            return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={hora ? "var(--color-ink)" : "var(--color-faint)"} strokeWidth={hora ? 1.6 : 0.8} />;
          })}
          {Array.from({ length: 12 }, (_, i) => {
            const [x, y] = punto(168, i * 30);
            return (
              <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={13} fill="var(--color-muted)" className="tabular-nums">
                {i === 0 ? 12 : i}
              </text>
            );
          })}
          <circle cx={C} cy={C} r={143} fill="none" stroke="var(--color-well)" strokeWidth={22} />
          {activas.map((c) => {
            const ini = aMinutos(horaHHMM(c.inicio));
            const a = angulo(ini) + 0.7;
            const b = Math.max(a + 2, angulo(ini + c.duracion) - 0.7);
            return (
              <Link key={c.id} href={`/pacientes/${c.pacienteId}`} aria-label={`${horaHHMM(c.inicio)}, ${c.paciente}, ${ESTADOS[c.estado].label}`}>
                {/* Fuera de 7 a 19 h va en un aro interior, para no confundirse con la misma hora de la jornada */}
                <path d={arco(ini >= 420 && ini < 1140 ? 143 : 124, a, b)} fill="none" stroke={ESTADOS[c.estado].color} strokeWidth={ini >= 420 && ini < 1140 ? 22 : 8} className="cursor-pointer transition-opacity hover:opacity-70">
                  <title>{`${horaHHMM(c.inicio)} ${c.paciente} (${ESTADOS[c.estado].label})`}</title>
                </path>
              </Link>
            );
          })}
          {enJornada && (
            <g style={{ "--angulo": `${angulo(min)}deg`, transform: `rotate(${angulo(min)}deg)`, transformOrigin: "200px 200px", animation: "aguja 0.9s var(--ease-suave)" } as React.CSSProperties}>
              <line x1={C} y1={8} x2={C} y2={76} stroke="var(--color-acento)" strokeWidth={3} strokeLinecap="round" />
              <circle cx={C} cy={76} r={4.5} fill="var(--color-acento)" />
            </g>
          )}
        </svg>
        <div className="absolute inset-[23%] flex flex-col items-center justify-center text-center">{children}</div>
      </div>
      <figcaption className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-muted">
        {estados.map((e) => (
          <span key={e} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm" style={{ background: ESTADOS[e].color }} /> {ESTADOS[e].label}
          </span>
        ))}
        {enJornada && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full bg-acento" /> Ahora, {horaHHMM(ahora)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

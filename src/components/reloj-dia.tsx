import Link from "next/link";
import type { EstadoTurno } from "@/db/schema";
import { ESTADOS } from "@/components/ui";
import { Manecillas } from "@/components/manecillas";
import { aMinutos, horaHHMM } from "@/lib/fechas";
import { repartir } from "@/lib/reloj";

type Cita = { id: number; inicio: Date; duracion: number; estado: EstadoTurno; paciente: string; pacienteId: number };

const C = 200; // centro del dibujo
const AFUERA = 194; // aro de puntos exterior
const ADENTRO = 150; // aro de puntos interior: las citas van entre los dos
const rad = (g: number) => ((g - 90) * Math.PI) / 180;
const punto = (r: number, g: number) => `${(C + r * Math.cos(rad(g))).toFixed(2)} ${(C + r * Math.sin(rad(g))).toFixed(2)}`;
const xy = (r: number, g: number) => punto(r, g).split(" ").map(Number);
/** Doce horas dan una vuelta: cada cita queda donde estaría la aguja de un reloj. */
const angulo = (min: number) => min / 2;
const arco = (r: number, a: number, b: number) => `M${punto(r, a)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${punto(r, b)}`;
/** Cinta entre dos radios. El borde del mismo color con unión redonda le suaviza las esquinas. */
const cinta = (r0: number, r1: number, a: number, b: number) =>
  `${arco(r1, a, b)}L${punto(r0, b)}A${r0} ${r0} 0 ${b - a > 180 ? 1 : 0} 0 ${punto(r0, a)}Z`;

/**
 * El día en un reloj de pared: entre los dos aros de puntos, cada cinta es una cita con el color de su estado y el nombre de quien
 * viene. Muestra de 7 a. m. a 7 p. m.; lo que cae fuera va en una línea delgada, para no confundirse con la misma hora de la jornada.
 */
export function RelojDia({ citas, ahora, children }: { citas: Cita[]; ahora: Date; children: React.ReactNode }) {
  const activas = citas.filter((c) => c.estado !== "cancelado" && c.estado !== "reprogramado");
  const estados = [...new Set(activas.map((c) => c.estado))];
  const conHora = activas.map((c) => {
    const ini = aMinutos(horaHHMM(c.inicio));
    return { ...c, ini, fin: ini + c.duracion, jornada: ini >= 420 && ini < 1140 };
  });
  const cintas = [...repartir(conHora.filter((c) => c.jornada)), ...conHora.filter((c) => !c.jornada).map((c) => ({ ...c, carril: 0, carriles: 1 }))];
  return (
    <figure className="mx-auto w-full max-w-[440px]">
      <svg viewBox="0 0 400 400" className="block w-full select-none" role="group" aria-label={`Reloj del día con ${activas.length} citas. El detalle está en la lista de abajo.`}>
        {[AFUERA, ADENTRO].map((r) =>
          Array.from({ length: 72 }, (_, i) => {
            const [x, y] = xy(r, i * 5);
            const hora = i % 6 === 0;
            return <circle key={`${r}-${i}`} cx={x} cy={y} r={hora ? 2.4 : i % 3 === 0 ? 1.6 : 0.9} fill={hora ? "var(--color-ink)" : "var(--color-faint)"} />;
          }),
        )}
        <circle cx={C} cy={C} r={132} fill="var(--color-canvas)" />
        {Array.from({ length: 60 }, (_, i) => (
          <path key={i} d={`M${punto(127, i * 6)}L${punto(i % 5 ? 123 : 118, i * 6)}`} stroke={i % 5 ? "#94a3b8" : "var(--color-muted)"} strokeWidth={i % 5 ? 1 : 1.8} strokeLinecap="round" />
        ))}
        {Array.from({ length: 12 }, (_, i) => {
          const [x, y] = xy(99, i * 30);
          return (
            <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={23} fontWeight={500} fill="var(--color-ink)" className="tabular-nums">
              {i || 12}
            </text>
          );
        })}
        {cintas.map((c, i) => {
          const color = ESTADOS[c.estado].color;
          const ancho = c.jornada ? 38 / c.carriles : 6;
          // `borde` es la mitad del trazo con que se redondean las esquinas: se descuenta para que la cinta mida lo justo.
          const borde = c.jornada ? Math.min(6, ancho / 4) : 1.5;
          const r1 = (c.jornada ? ADENTRO + 41 - c.carril * ancho : ADENTRO - 8) - borde;
          const r0 = r1 - ancho + borde * 2 + (c.carriles > 1 ? 2 : 0);
          const medio = (r0 + r1) / 2;
          const margen = ((borde + 0.8) / medio) * (180 / Math.PI);
          const a = angulo(c.ini) + margen;
          const b = Math.max(a + 0.5, angulo(c.fin) - margen);
          const largo = ((b - a) * Math.PI * medio) / 180 + borde;
          const partes = c.paciente.split(" ");
          const nombre = [partes[0], partes.slice(0, 2).map((x) => x[0]).join("")].find((x) => x.length * 6.8 <= largo);
          const cabe = c.jornada && ancho >= 12 && nombre;
          const abajo = (a + b) / 2 % 360 > 95 && (a + b) / 2 % 360 < 265;
          return (
            <Link key={c.id} href={`/pacientes/${c.pacienteId}`} aria-label={`${horaHHMM(c.inicio)}, ${c.paciente}, ${ESTADOS[c.estado].label}`} className="group">
              <title>{`${horaHHMM(c.inicio)} ${c.paciente} (${ESTADOS[c.estado].label})`}</title>
              {/* Al abrir el día, cada cita se dibuja en el orden de las horas. */}
              <mask id={`cinta-${c.id}`} maskUnits="userSpaceOnUse" x={0} y={0} width={400} height={400}>
                <path d={arco(medio, a - 4, b + 4)} fill="none" stroke="#fff" strokeWidth={ancho + 10} pathLength={1} strokeDasharray="1 2" style={{ animation: `trazar 0.45s var(--ease-suave) ${Math.min(i * 0.07, 0.8)}s backwards` }} />
              </mask>
              <g mask={`url(#cinta-${c.id})`} className="transition-opacity group-hover:opacity-70">
                <path d={cinta(r0, r1, a, b)} fill={`color-mix(in srgb, ${color} 46%, white)`} stroke={`color-mix(in srgb, ${color} 46%, white)`} strokeWidth={borde * 2} strokeLinejoin="round" />
                {cabe && (
                  <>
                    <path id={`nombre-${c.id}`} d={abajo ? arco(medio, b, a) : arco(medio, a, b)} fill="none" />
                    <text fontSize={ancho < 16 ? 10.5 : 12} fontWeight={600} fill="var(--color-ink)" dominantBaseline="central" textAnchor="middle">
                      <textPath href={`#nombre-${c.id}`} startOffset="50%">
                        {nombre}
                      </textPath>
                    </text>
                  </>
                )}
              </g>
            </Link>
          );
        })}
        <Manecillas ahora={ahora.getTime()} />
      </svg>
      <div className="mt-4 text-center">{children}</div>
      {estados.length > 0 && (
        <figcaption className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-muted">
          {estados.map((e) => (
            <span key={e} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm" style={{ background: `color-mix(in srgb, ${ESTADOS[e].color} 46%, white)` }} /> {ESTADOS[e].label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

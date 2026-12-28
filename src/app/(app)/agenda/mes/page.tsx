import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { getSemana } from "@/lib/disponibilidad";
import { ESTADOS, LinkButton, PageHeader } from "@/components/ui";
import { VistaToggle } from "@/components/vista-toggle";
import { FiltrosAgenda, leerFiltros, qsFiltros } from "@/components/filtros-agenda";
import { DIAS_CORTOS, horaHHMM, hoyISO, lunesDe } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { LeyendaAgenda, MarcaSinPago } from "@/components/agenda-cuadricula";

export const metadata: Metadata = { title: "Agenda del mes" };

export default async function MesPage({ searchParams }: PageProps<"/agenda/mes">) {
  await connection();
  const u = await requerir("agenda");
  const sede = await requerirSede();
  const sp = await searchParams;
  const hoy = hoyISO();
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : hoy.slice(0, 7);
  const filtro = leerFiltros(sp, u);
  const inicio = lunesDe(`${mes}-01`);
  const { dias } = await getSemana(inicio, sede.id, filtro, 42);
  // La sexta semana sólo se muestra si el mes la alcanza.
  const visibles = dias.slice(0, dias[35].fecha.startsWith(mes) ? 42 : 35);
  const mover = (n: number) => {
    const [y, m] = mes.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `/agenda/mes?mes=${d.toISOString().slice(0, 7)}${qsFiltros(filtro)}`;
  };
  const nombre = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-15T12:00:00Z`));

  return (
    <div>
      <PageHeader title="Agenda del mes" subtitle={sede.nombre} action={puede(u.rol, "agendar") && <LinkButton href="/agenda/nuevo">Nuevo turno</LinkButton>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <VistaToggle actual="mes" fecha={mes === hoy.slice(0, 7) ? hoy : `${mes}-01`} qs={qsFiltros(filtro)} />
        <div className="flex items-center gap-1">
          <Link href={mover(-1)} className="btn-circle !size-10" aria-label="Mes anterior">
            <ArrowLeft size={16} />
          </Link>
          <span className="min-w-44 text-center font-semibold first-letter:uppercase">{nombre}</span>
          <Link href={mover(1)} className="btn-circle !size-10" aria-label="Mes siguiente">
            <ArrowRight size={16} />
          </Link>
        </div>
        {mes !== hoy.slice(0, 7) && (
          <Link href={`/agenda/mes?mes=${hoy.slice(0, 7)}${qsFiltros(filtro)}`} className="btn-ghost">
            Este mes
          </Link>
        )}
      </div>
      <FiltrosAgenda base="/agenda/mes" oculto={{ mes }} sedeId={sede.id} filtro={filtro} />

      <LeyendaAgenda />

      <div className="card overflow-x-auto">
        <div className="grid min-w-[760px] grid-cols-7">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <div key={d} className="border-b border-line px-3 py-2 text-[13px] text-muted">
              {DIAS_CORTOS[d]}
            </div>
          ))}
          {visibles.map((d) => {
            const fuera = !d.fecha.startsWith(mes);
            const cerrado = d.bloqueos.find(({ b }) => (b.tipo === "feriado" || b.tipo === "cierre_sede") && !b.horaDesde);
            const activas = d.turnos.filter((t) => t.estado !== "cancelado");
            return (
              <Link
                key={d.fecha}
                href={`/agenda?fecha=${d.fecha}${qsFiltros(filtro)}`}
                aria-label={`${d.fecha}: ${activas.length} citas${cerrado ? `, ${cerrado.b.motivo}` : ""}`}
                className={`min-h-28 border-b border-r border-line p-2 transition-colors hover:bg-brand-50 [&:nth-child(7n)]:border-r-0 ${fuera ? "bg-well/50 text-faint" : cerrado || !d.franjas.length ? "bg-well/60" : ""}`}
              >
                <span className="flex items-center justify-between">
                  <span className={`grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums ${d.fecha === hoy ? "bg-acento-700 text-white" : ""}`}>{Number(d.fecha.slice(8))}</span>
                  {activas.length > 0 && <span className="text-[13px] text-muted">{activas.length}</span>}
                </span>
                {cerrado && <span className="mt-1 block truncate text-xs text-danger">{cerrado.b.motivo.replace(/^Festivo: /, "")}</span>}
                <span className="mt-1 block space-y-0.5">
                  {activas.slice(0, 3).map((t) => (
                    <span key={t.id} className="flex items-center gap-1.5 truncate text-xs">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: ESTADOS[t.estado].color }} />
                      <span className="tabular-nums">{horaHHMM(t.inicio)}</span>
                      <span className="min-w-0 flex-1 truncate">{t.paciente}</span>
                      {t.sinPago && <MarcaSinPago />}
                    </span>
                  ))}
                  {activas.length > 3 && <span className="block text-xs text-muted">y {activas.length - 3} más</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-[13px] text-muted">Toca un día para abrirlo. En gris, los días sin atención.</p>
    </div>
  );
}

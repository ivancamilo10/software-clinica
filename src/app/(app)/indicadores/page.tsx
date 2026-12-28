import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { getSedeActual } from "@/lib/sede";
import { getIndicadores } from "@/lib/indicadores";
import { getMesesAnteriores } from "@/lib/anterior";
import { leerRango } from "@/lib/rango";
import { listProfesionales } from "@/lib/queries";
import { serviciosConSalas } from "@/lib/salas";
import { fmtDiaISO, fmtMoneda } from "@/lib/fechas";
import { Cifra, Empty, PageHeader } from "@/components/ui";
import { Barras, Columnas, Dona } from "@/components/ui/charts";
import { HistorialAnterior } from "@/components/historial-anterior";
import { FiltroRango } from "@/components/filtro-rango";
import { SERIES_CITAS } from "@/lib/series";

export const metadata: Metadata = { title: "Indicadores" };

/** Cómo cambió frente al período anterior de igual duración. */
function Cambio({ a, b, fmt = String }: { a: number; b: number; fmt?: (n: number) => string }) {
  if (a === b) return <>igual que el período anterior</>;
  return (
    <>
      {a > b ? "más" : "menos"} que antes ({fmt(b)})
    </>
  );
}

export default async function IndicadoresPage({ searchParams }: PageProps<"/indicadores">) {
  await connection();
  const u = await requerir("indicadores");
  const sp = await searchParams;
  const { desde, hasta } = leerRango(sp);
  const sede = await getSedeActual();
  // Un profesional clínico sólo ve sus propias cifras.
  const propio = u.rol === "medico" ? (u.profesionalId ?? -1) : undefined;
  const profesionalId = propio ?? (Number(sp.profesional) || undefined);
  const servicioId = Number(sp.servicio) || undefined;
  const [d, pros, servicios, antes] = await Promise.all([getIndicadores({ desde, hasta, sedeId: sede?.id, profesionalId, servicioId }), listProfesionales({ soloActivos: true }), serviciosConSalas(), propio ? [] : getMesesAnteriores(sede?.id)]);
  const { actual: a, previo: b } = d;
  const pct = (n: number) => `${n.toFixed(1).replace(".", ",")} %`;
  const porAtender = Math.max(0, a.agendadas - a.atendidas - a.ausentes - a.canceladas);
  const estadosCitas = [
    { nombre: "Atendidas", v: a.atendidas, serie: 0, color: "#3f8f70" },
    { nombre: "Por atender", v: porAtender, serie: 1, color: "#0f62fe" },
    { nombre: "No asistieron", v: a.ausentes, serie: 2, color: "#d0605a" },
    { nombre: "Canceladas", v: a.canceladas, serie: 3, color: "#a3afbf" },
  ].filter((x) => x.v > 0);
  const extra: Record<string, string> = { ...(profesionalId && !propio && { profesional: String(profesionalId) }), ...(servicioId && { servicio: String(servicioId) }) };
  const verIngresos = puede(u.rol, "verIngresos");
  const qs = new URLSearchParams({ ...extra, desde, hasta });

  return (
    <div>
      <PageHeader
        title="Indicadores"
        subtitle={`${sede?.nombre ?? "Todas las sedes"}, comparado con los ${d.dias} días anteriores.`}
        action={
          <div className="flex gap-2">
            <a href={`/indicadores/exportar?${qs}&formato=csv`} className="btn-ghost">
              Descargar Excel
            </a>
            <a href={`/indicadores/exportar?${qs}&formato=pdf`} className="btn-ghost">
              Descargar PDF
            </a>
          </div>
        }
      />
      <FiltroRango base="/indicadores" desde={desde} hasta={hasta} extra={extra}>
        {!propio && (
          <label className="flex flex-col gap-1">
            <span className="label">Profesional</span>
            <select name="profesional" defaultValue={profesionalId ?? ""} className="input h-10 w-auto">
              <option value="">Todos</option>
              {pros.map(({ p }) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="label">Servicio</span>
          <select name="servicio" defaultValue={servicioId ?? ""} className="input h-10 w-auto max-w-64">
            <option value="">Todos</option>
            {servicios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
      </FiltroRango>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra k="Citas agendadas" v={a.agendadas} sub={<Cambio a={a.agendadas} b={b.agendadas} />} />
        <Cifra k="Confirmadas" v={a.confirmadas} sub={<Cambio a={a.confirmadas} b={b.confirmadas} />} />
        <Cifra k="Atendidas" v={a.atendidas} sub={<Cambio a={a.atendidas} b={b.atendidas} />} />
        <Cifra k="Canceladas" v={a.canceladas} sub={<Cambio a={a.canceladas} b={b.canceladas} />} />
        <Cifra k="Tasa de inasistencia" v={pct(a.inasistencia)} sub={<Cambio a={a.inasistencia} b={b.inasistencia} fmt={pct} />} tono={a.inasistencia > 15 ? "alerta" : undefined} />
        <Cifra k="Pacientes nuevos" v={a.nuevos} sub={`${a.recurrentes} recurrentes`} />
        {verIngresos && <Cifra k="Ingresos cobrados" v={fmtMoneda(a.ingresos + a.productos)} sub={a.productos ? `${fmtMoneda(a.productos)} en productos` : <Cambio a={a.ingresos} b={b.ingresos + b.productos} fmt={fmtMoneda} />} />}
        {verIngresos && <Cifra k="Facturado electrónicamente" v={fmtMoneda(a.facturado)} sub={`${a.facturas} facturas${a.rechazadas ? `, ${a.rechazadas} rechazadas` : ""}`} />}
        <Cifra k="Consentimientos firmados" v={a.firmados} />
        <Cifra k="Consentimientos pendientes" v={a.pendientes} tono={a.pendientes ? "alerta" : undefined} sub="enviados y sin firmar" />
        <Cifra k="Agendadas por WhatsApp" v={a.whatsapp} />
        {a.portal > 0 && <Cifra k="Agendadas por la web" v={a.portal} />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="section-title mb-3">Citas por resultado</h2>
          {estadosCitas.length ? <Dona etiqueta="Distribución de citas por resultado" datos={estadosCitas} centro="citas" formato="numero" /> : <Empty>No hay citas en este período.</Empty>}
        </section>
        <section className="card p-5">
          <h2 className="section-title mb-3">Citas por día</h2>
          <Columnas etiqueta="Citas por día según su resultado" series={SERIES_CITAS} datos={d.serie.map((x) => ({ x: x.dia.slice(8), titulo: fmtDiaISO(x.dia), v: { atendidas: x.atendidas, otras: x.otras, ausentes: x.ausentes } }))} />
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="section-title mb-4">Servicios más atendidos</h2>
          {d.porServicio.length ? <Barras datos={d.porServicio.map((s) => ({ nombre: s.nombre, v: s.n, texto: String(s.n), sub: verIngresos ? `${fmtMoneda(s.ingresos)} cobrados` : undefined }))} /> : <Empty>Sin atenciones en el período.</Empty>}
        </section>
        <section className="card p-5">
          <h2 className="section-title mb-4">Por profesional</h2>
          {d.porProfesional.length ? <Barras datos={d.porProfesional.map((s) => ({ nombre: s.nombre, v: s.atendidas, texto: String(s.atendidas), sub: `${s.ausentes} no asistieron` }))} /> : <Empty>Sin citas en el período.</Empty>}
        </section>
        <section className="card p-5">
          <h2 className="section-title mb-4">Productos por reponer</h2>
          {d.inventario.length === 0 && <Empty>Todo está por encima del mínimo.</Empty>}
          <ul className="divide-y divide-line text-sm">
            {d.inventario.map((x) => (
              <li key={x.nombre} className="flex justify-between gap-4 py-2">
                <span>{x.nombre}</span>
                <span className="text-muted">
                  <b className="font-semibold text-danger">{x.stock}</b> de {x.minimo}
                </span>
              </li>
            ))}
          </ul>
          {d.inventario.length > 0 && (
            <Link href="/inventario" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">
              Ir a productos
            </Link>
          )}
        </section>
      </div>
      <HistorialAnterior meses={antes} verIngresos={verIngresos} />
    </div>
  );
}

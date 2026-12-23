import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus } from "@/components/iconos";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { Empty, EstadoBadge } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { getCitasPaciente } from "@/lib/cuenta";
import { fmtFechaHora, hoyISO } from "@/lib/fechas";
import { puede } from "@/lib/permisos";

export const metadata: Metadata = { title: "Citas del paciente" };

export default async function CitasPage({ params }: PageProps<"/pacientes/[id]/citas">) {
  const u = await requerir("pacientes");
  const id = Number((await params).id);
  const citas = await getCitasPaciente(id);
  const hoy = hoyISO();
  const proximas = citas.filter((c) => hoyISO(c.t.inicio) >= hoy && ["pendiente", "confirmado", "en_sala", "en_atencion"].includes(c.t.estado)).reverse();
  const anteriores = citas.filter((c) => !proximas.includes(c));
  const n = (e: string) => citas.filter((c) => c.t.estado === e).length;
  const verAgenda = puede(u.rol, "agenda");
  const lista = (l: typeof citas) => (
    <ul className="card divide-y divide-line px-5">
      {l.map(({ t, profesional, sede, servicio }) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0">
            <p className="font-semibold">{fmtFechaHora(t.inicio)}</p>
            <p className="text-sm text-muted">
              {servicio ?? "Consulta"} con {profesional}, {sede}
            </p>
          </div>
          <span className="flex items-center gap-3">
            <EstadoBadge estado={t.estado} />
            {verAgenda && (
              <Link href={`/agenda?fecha=${hoyISO(t.inicio)}`} className="btn-accion">
                Ver ese día
              </Link>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-8">
      <CabeceraPaciente id={id} u={u} activa="citas" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p>
          Ha venido <b>{n("atendido")}</b> {n("atendido") === 1 ? "vez" : "veces"}, faltó <b>{n("ausente")}</b> y canceló <b>{n("cancelado")}</b>.
        </p>
        {puede(u.rol, "agendar") && (
          <Link href={`/agenda/nuevo?paciente=${id}`} className="btn-primary">
            <CalendarPlus size={16} /> Agendar cita
          </Link>
        )}
      </div>
      <section className="space-y-3">
        <h2 className="section-title">Próximas</h2>
        {proximas.length ? lista(proximas) : <div className="card"><Empty>No tiene citas próximas.</Empty></div>}
      </section>
      <section className="space-y-3">
        <h2 className="section-title">Anteriores</h2>
        {anteriores.length ? lista(anteriores) : <div className="card"><Empty>Sin citas anteriores.</Empty></div>}
      </section>
    </div>
  );
}

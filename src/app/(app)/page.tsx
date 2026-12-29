import { Suspense } from "react";
import Link from "next/link";
import { TableroAdmin } from "@/components/tablero-admin";
import { Check, DoorOpen, UserPlus, CalendarPlus } from "@/components/iconos";
import { getPanel } from "@/lib/queries";
import { requerir } from "@/lib/auth";
import { requerirSede } from "@/lib/sede";
import { atiende, puede } from "@/lib/permisos";
import { Avatar, Empty, EstadoBadge } from "@/components/ui";
import { RelojDia } from "@/components/reloj-dia";
import { contarChats } from "@/lib/whatsapp";
import { alertasAbiertas } from "@/lib/calidad";
import { moduloActivo } from "@/lib/plan";
import { AtenderBtn, EstadoBtn } from "@/components/turno-botones";
import { Escuchar } from "@/components/escuchar";
import { rutaVoz, textoDelDia } from "@/lib/voz";
import { getManana } from "@/lib/manana";
import { rotuloSobreturno } from "@/lib/urgencias";
import { fraseDelDia, frasePendiente } from "@/lib/manana-texto";
import { fmtDiaISO, fmtHora, fmtMoneda } from "@/lib/fechas";

export default async function PanelPage() {
  const u = await requerir("panel");
  const sede = await requerirSede();
  const verCaja = puede(u.rol, "verIngresos");
  const soloMios = u.rol === "medico" && !!u.profesionalId;
  const d = await getPanel(sede.id, { profesionalId: soloMios ? (u.profesionalId ?? undefined) : undefined, conCaja: verCaja });

  const [manana, esperan, alertas] = await Promise.all([puede(u.rol, "clinico") ? getManana(u, sede.id) : null, puede(u.rol, "chat") && moduloActivo("whatsapp") ? contarChats().then((c) => c.espera) : 0, puede(u.rol, "supervision") && moduloActivo("supervision") ? alertasAbiertas() : 0]);
  const oir = manana ? textoDelDia(u.nombre, manana) : "";
  const operaAgenda = puede(u.rol, "operarAgenda");
  const atendidos = d.turnosHoy.filter((t) => t.estado === "atendido").length;
  const enSala = d.turnosHoy.filter((t) => t.estado === "en_sala");
  const pendientes = d.turnosHoy.filter((t) => t.estado === "pendiente" || t.estado === "confirmado").length;
  // El siguiente a atender: primero quien ya llegó, si no, el próximo turno sin atender.
  const siguiente = d.turnosHoy.find((t) => t.estado === "en_atencion") ?? enSala[0] ?? d.turnosHoy.find((t) => t.estado === "pendiente" || t.estado === "confirmado");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Hola, {nombreCorto(u.nombre)}</h1>
          <p className="mt-1 text-sm text-muted first-letter:uppercase">
            {fmtDiaISO(d.hoy)} · {sede.nombre}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puede(u.rol, "editarPaciente") && (
            <Link href="/pacientes/nuevo" className="btn-ghost">
              <UserPlus size={15} /> Nuevo paciente
            </Link>
          )}
          {puede(u.rol, "agendar") && (
            <Link href="/agenda/nuevo" className="btn-primary">
              <CalendarPlus size={16} /> Nuevo turno
            </Link>
          )}
        </div>
      </div>

      <section className="card grid items-center gap-x-10 gap-y-8 p-5 sm:p-8 lg:grid-cols-[420px_minmax(0,1fr)]">
        <RelojDia citas={d.turnosHoy} ahora={new Date()}>
          {siguiente ? (
            <>
              <p className="text-[13px] text-muted">{siguiente.estado === "en_atencion" ? "En consulta" : siguiente.estado === "en_sala" ? "Ya llegó" : "Sigue"}</p>
              <Link href={`/pacientes/${siguiente.pacienteId}`} className="con-remate line-clamp-2 text-xl font-semibold leading-tight hover:text-brand">
                {siguiente.paciente}
              </Link>
              <p className="mt-0.5 text-sm tabular-nums text-muted">{fmtHora(siguiente.inicio)}</p>
              <div className="mt-2">
                {atiende(u) && u.profesionalId === siguiente.profesionalId && !siguiente.tieneConsulta ? (
                  <AtenderBtn pacienteId={siguiente.pacienteId} turnoId={siguiente.id} profesionalId={siguiente.profesionalId} />
                ) : (
                  <Link href={`/pacientes/${siguiente.pacienteId}`} className="text-sm font-semibold text-brand hover:underline">
                    Abrir ficha
                  </Link>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">{d.turnosHoy.length ? "No queda nadie por atender hoy." : "Hoy no hay citas."}</p>
          )}
        </RelojDia>
        <div className="space-y-8">
        <dl className="grid grid-cols-2 gap-x-5 gap-y-7 sm:gap-x-8 2xl:grid-cols-3">
          <Dato href="/agenda" k={soloMios ? "Mis citas de hoy" : "Citas de hoy"} v={d.turnosHoy.length} sub={`${atendidos} atendida${atendidos === 1 ? "" : "s"}, ${pendientes} por atender`} />
          <Dato k="En sala de espera" v={enSala.length} sub={enSala.length ? enSala.map((t) => t.paciente.split(" ")[0]).join(", ") : "nadie esperando"} />
          {verCaja ? (
            <Dato href="/caja" k="Cobrado este mes" v={fmtMoneda(d.cobradoMes)} sub={d.pendienteMes ? `${fmtMoneda(d.pendienteMes)} por cobrar` : "sin pendientes"} />
          ) : (
            <Dato href={puede(u.rol, "pacientes") ? "/pacientes" : undefined} k="Pacientes" v={d.totalPacientes} sub="registrados" />
          )}
          <Dato k="Asistencia en 30 días" v={`${d.tasaAsistencia} %`} sub={`${100 - d.tasaAsistencia} % no llegó`} />
          {esperan > 0 && <Dato href="/chat?estado=espera" k="Esperan en WhatsApp" v={esperan} sub="piden hablar con una persona" />}
          {alertas > 0 && <Dato href="/supervision" k="Alertas de calidad" v={alertas} sub="sin atender" />}
        </dl>
        {manana && (
          <div className="border-t border-line pt-7" aria-labelledby="manana" role="region">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="manana" className="section-title">
                Lo de hoy en un minuto
              </h2>
              <Escuchar texto={oir} audio={rutaVoz(oir)} />
            </div>
            <p className="mt-2 max-w-[42ch] text-xl leading-snug">{fraseDelDia(manana.dia)}</p>
            {manana.pendientes.length ? (
              <ul className="mt-3 divide-y divide-line">
                {manana.pendientes.map((p) => (
                  <li key={p.clave}>
                    <Link href={p.href} className="group flex min-h-12 items-center gap-3 py-2.5">
                      <span className={`size-2.5 shrink-0 rounded-full ${p.urgente ? "bg-danger" : "bg-brand"}`} aria-hidden />
                      <span className={`flex-1 group-hover:text-brand ${p.urgente ? "font-semibold" : ""}`}>{frasePendiente(p)}</span>
                      <span className="text-sm font-semibold text-brand">Ver</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted">Nada pendiente: consentimientos, resultados y pacientes al día.</p>
            )}
          </div>
        )}
        </div>
      </section>

      {u.rol === "admin" && verCaja && (
        <Suspense fallback={<div className="esqueleto h-96" />}>
          <TableroAdmin sedeId={sede.id} />
        </Suspense>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="section-title">{soloMios ? "Mi agenda de hoy" : "Agenda de hoy"}</h2>
          <Link href="/agenda" className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
            Ver agenda completa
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
                    {t.sobreturno && <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-danger">{rotuloSobreturno(t.motivo).toUpperCase()}</span>}
                  </p>
                  {!!manana?.fichas[t.id]?.length && (
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px]">
                      {manana.fichas[t.id].map((f) => (
                        <span key={f.texto} className={f.tono === "alerta" ? "font-semibold text-danger" : f.tono === "bien" ? "font-semibold text-success" : "text-muted"}>
                          {f.texto}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                <EstadoBadge estado={t.estado} />
                <div className="flex items-center gap-1.5">
                  {operaAgenda && t.estado === "pendiente" && <EstadoBtn id={t.id} estado="confirmado" label="Confirmar" icon={<Check size={14} />} />}
                  {operaAgenda && (t.estado === "pendiente" || t.estado === "confirmado") && <EstadoBtn id={t.id} estado="en_sala" label="Llegó" icon={<DoorOpen size={14} />} />}
                  {atiende(u) && u.profesionalId === t.profesionalId && t.estado !== "atendido" && t.estado !== "cancelado" && t.estado !== "reprogramado" && t.estado !== "ausente" && !t.tieneConsulta && (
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

function Dato({ k, v, sub, href }: { k: string; v: React.ReactNode; sub: string; href?: string }) {
  return (
    <div>
      <dt className="label">{href ? <Link href={href} className="hover:text-brand hover:underline">{k}</Link> : k}</dt>
      <dd>
        <span className="con-remate block text-2xl font-semibold leading-tight sm:text-[36px] tabular-nums">{v}</span>
        <span className="text-sm text-muted">{sub}</span>
      </dd>
    </div>
  );
}

/** "Dra. Rania Salem" → "Dra. Rania"; "Recepción" → "Recepción". */
function nombreCorto(n: string) {
  const partes = n.split(" ");
  return /^Dra?\.$/.test(partes[0]) ? partes.slice(0, 2).join(" ") : partes[0];
}

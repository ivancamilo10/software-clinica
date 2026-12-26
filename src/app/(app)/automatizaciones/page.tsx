import type { Metadata } from "next";
import Link from "next/link";
import { ConfigForm } from "@/components/config-form";
import { Aviso, PageHeader } from "@/components/ui";
import { requerir } from "@/lib/auth";
import { AUTOMATICOS, getAutomatizaciones } from "@/lib/automatizaciones";
import { MENSAJES, type Automatico } from "@/lib/automatizaciones-reglas";
import { getConfig } from "@/lib/configuracion";
import { hoyISO, sumarDias } from "@/lib/fechas";
import { modo } from "@/lib/modos";

export const metadata: Metadata = { title: "Automatizaciones" };

const NUEVAS: Record<Automatico, { titulo: string; cuando: string }> = {
  inasistencias: { titulo: "Recuperar a quien no vino", cuando: "Al día siguiente de una cita marcada «No asistió», le ofrece otra fecha." },
  paquetes: { titulo: "Sesiones por vencer", cuando: "Faltando 20 días para que venza un paquete con sesiones sin usar y sin cita puesta." },
  presupuestos: { titulo: "Presupuesto sin respuesta", cuando: "A los 4 días de un presupuesto entregado que nadie ha aceptado ni rechazado. Una sola vez." },
  saldos: { titulo: "Saldo pendiente", cuando: "Una vez al mes, si un presupuesto aceptado lleva más de 30 días sin abonos. No dice cuánto debe." },
  cumpleanos: { titulo: "Feliz cumpleaños", cuando: "El día del cumpleaños. Si cae domingo o festivo, no se envía." },
};

export default async function AutomatizacionesPage() {
  await requerir("configuracion");
  const [{ porSalir, hechos }, c, r, o, a, i] = await Promise.all([getAutomatizaciones(), getConfig("automatizaciones"), getConfig("recordatorios"), getConfig("opinion"), getConfig("asistente"), getConfig("informeMensual")]);
  const m = modo("whatsapp");
  const yaSolas = [
    { titulo: "Agendar, mover y cancelar citas por WhatsApp", detalle: "El asistente contesta a toda hora.", activa: a.activo, href: "/chat/conexion" },
    { titulo: "Recordatorio de la cita", detalle: r.horasAntes.length ? `${r.horasAntes.join(" y ")} horas antes.` : "Sin horas elegidas.", activa: r.horasAntes.length > 0, n: hechos.recordatorios, href: "/recordatorios" },
    { titulo: "Cuestionario antes de la cita", detalle: r.anamnesisHoras ? `${r.anamnesisHoras} horas antes.` : "Apagado.", activa: r.anamnesisHoras > 0, href: "/recordatorios" },
    { titulo: "Consentimiento para firmar en el celular", detalle: "Al agendar un procedimiento que lo exige.", activa: r.consentimientoAlAgendar, href: "/recordatorios" },
    { titulo: "Cuidados posteriores", detalle: "Al firmar la consulta.", activa: r.indicacionesAlAtender, href: "/recordatorios" },
    { titulo: "Cómo sigue después del procedimiento", detalle: "En los días que tiene cada servicio.", activa: true, n: hechos.seguimientos, href: "/seguimiento" },
    { titulo: "Opinión y reseña en Google", detalle: `${o.horas} ${o.horas === 1 ? "hora" : "horas"} después de la cita.`, activa: o.activo, n: hechos.opinion, href: "/encuestas" },
    { titulo: "Retoque de la aplicación facial", detalle: "Cuando se acerca la fecha que puso la doctora.", activa: true, n: hechos.retoques, href: "/tareas" },
    { titulo: "Ya le toca volver", detalle: hechos.serviciosVolver ? `${hechos.serviciosVolver} ${hechos.serviciosVolver === 1 ? "servicio tiene" : "servicios tienen"} fecha de regreso.` : "Ningún servicio tiene fecha de regreso todavía.", activa: hechos.serviciosVolver > 0, n: hechos.volver, href: "/salas" },
    { titulo: "Informe del mes al correo", detalle: `El día ${i.dia} de cada mes.`, activa: i.activo, href: "/informe-mensual" },
  ];
  const total = hechos.recordatorios + hechos.seguimientos + hechos.opinion + hechos.retoques + hechos.volver + AUTOMATICOS.reduce((n, t) => n + hechos[t], 0);
  const ejemplo = sumarDias(hoyISO(), 20);

  return (
    <div className="space-y-8">
      <PageHeader title="Automatizaciones" subtitle="Lo que el software hace por ti. Enciende sólo lo que quieras: ningún mensaje nombra el tratamiento." />
      {m === "sin_configurar" && <Aviso tono="aviso">El WhatsApp de la consulta todavía no está conectado. Puedes dejar todo listo: los mensajes empiezan a salir cuando se conecte.</Aviso>}
      {total > 0 && (
        <p className="text-lg">
          <b className="con-remate text-3xl font-semibold tabular-nums">{total}</b> {total === 1 ? "mensaje que nadie tuvo que escribir" : "mensajes que nadie tuvo que escribir"} en los últimos 30 días.
        </p>
      )}

      <section className="card p-5 sm:p-6" aria-labelledby="nuevas">
        <h2 id="nuevas" className="section-title">
          Mensajes que puedes encender
        </h2>
        <p className="mb-2 mt-1 max-w-[75ch] text-sm text-muted">Sólo a quien aceptó recibir WhatsApp, en horario de oficina, nunca domingos ni festivos, y máximo una invitación por semana a cada persona.</p>
        <ConfigForm clave="automatizaciones" boton="Guardar cambios">
          <ul className="divide-y divide-line">
            {AUTOMATICOS.map((t) => (
              <li key={t} className="py-4">
                <label className="flex cursor-pointer items-start gap-4">
                  <input type="checkbox" role="switch" name={t} defaultChecked={c[t]} className="interruptor mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{NUEVAS[t].titulo}</span>
                    <span className="block text-sm text-muted">{NUEVAS[t].cuando}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm text-muted">
                    <b className="block text-lg font-semibold tabular-nums leading-tight text-ink">{porSalir[t]}</b>
                    {c[t] ? "por salir" : "en lista"}
                  </span>
                </label>
                <details className="ml-[60px] mt-1 text-sm">
                  <summary className="w-fit cursor-pointer font-semibold text-brand">Ver el mensaje{hechos[t] > 0 && ` (${hechos[t]} este mes)`}</summary>
                  <p className="mt-2 max-w-[60ch] rounded-2xl rounded-tl-sm bg-emerald-50 px-4 py-3">{MENSAJES[t]("Laura", t === "paquetes" ? ejemplo : undefined)}</p>
                </details>
              </li>
            ))}
          </ul>
        </ConfigForm>
      </section>

      <section aria-labelledby="ya">
        <h2 id="ya" className="section-title mb-3">
          Lo demás que trabaja solo
        </h2>
        <ul className="card divide-y divide-line px-2">
          {yaSolas.map((x) => (
            <li key={x.titulo}>
              <Link href={x.href} className="group flex min-h-16 items-center gap-4 rounded-lg px-3 py-3">
                <span className={`pill shrink-0 ${x.activa ? "bg-emerald-50 text-emerald-800" : "bg-well text-muted"}`}>{x.activa ? "Activa" : "Apagada"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold group-hover:text-brand">{x.titulo}</span>
                  <span className="block text-sm text-muted">{x.detalle}</span>
                </span>
                {!!x.n && <span className="hidden shrink-0 text-sm tabular-nums text-muted sm:block">{x.n} este mes</span>}
                <span className="shrink-0 text-sm font-semibold text-brand">Ajustar</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

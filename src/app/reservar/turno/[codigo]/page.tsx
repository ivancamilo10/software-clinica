import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CalendarCheck2, CalendarX2, MapPin, Stethoscope } from "@/components/iconos";
import { getTurnoPorCodigo, HORAS_MINIMAS } from "@/lib/portal";
import { cancelarReserva, confirmarReserva } from "@/lib/portal-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtDiaISO, fmtHora, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Tu cita" };

export default async function TurnoPortalPage({ params, searchParams }: PageProps<"/reservar/turno/[codigo]">) {
  const [{ codigo }, sp] = await Promise.all([params, searchParams]);
  const r = await getTurnoPorCodigo(codigo);
  if (!r) notFound();
  const { t, activo, cancelable } = r;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      {sp.nuevo && activo && (
        <p className="rounded-xl bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800">
          ¡Listo, {r.nombre.split(" ")[0]}! Tu cita quedó reservada. Guarda este enlace para confirmarla o cancelarla.
        </p>
      )}
      <section className="card space-y-5 p-6">
        <div className="flex items-center gap-3">
          <span className={`grid size-12 place-items-center rounded-full ${activo ? "bg-brand-50 text-brand" : "bg-rose-50 text-danger"}`}>
            {activo ? <CalendarCheck2 size={22} /> : <CalendarX2 size={22} />}
          </span>
          <div>
            <p className="text-xs text-muted">
              {t.estado === "confirmado" ? "Cita confirmada" : t.estado === "pendiente" ? "Cita reservada" : t.estado === "cancelado" ? "Cita cancelada" : "Cita finalizada"}
            </p>
            <h1 className="text-2xl font-semibold first-letter:uppercase">{fmtDiaISO(hoyISO(t.inicio))}</h1>
            <p className="text-lg font-semibold text-brand">{fmtHora(t.inicio)}</p>
          </div>
        </div>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Stethoscope size={16} className="text-muted" /> {r.profesional} · {r.especialidad}
          </li>
          <li className="flex items-center gap-2">
            <MapPin size={16} className="text-muted" /> {r.sede}
            {r.direccion && ` · ${r.direccion}`}
          </li>
        </ul>
        {activo && <p className="rounded-xl bg-well px-4 py-3 text-xs text-muted">Llega 15 minutos antes con tu documento de identidad y, si tienes, el carné de tu EPS.</p>}

        {activo && (
          <div className="flex flex-wrap gap-3">
            {t.estado === "pendiente" && (
              <ActionForm action={confirmarReserva}>
                <input type="hidden" name="codigo" value={codigo} />
                <SubmitButton>Confirmar asistencia</SubmitButton>
              </ActionForm>
            )}
            {cancelable ? (
              <ActionForm action={cancelarReserva}>
                <input type="hidden" name="codigo" value={codigo} />
                <button className="h-11 rounded-full px-5 text-sm font-semibold text-danger hover:bg-rose-50">No puedo asistir: cancelar</button>
              </ActionForm>
            ) : (
              <p className="text-xs text-muted">Faltan menos de {HORAS_MINIMAS} horas: para cancelar, llámanos.</p>
            )}
          </div>
        )}
      </section>
      <Link href="/reservar" className="block text-center text-sm font-semibold text-brand">
        Reservar otra cita
      </Link>
    </div>
  );
}

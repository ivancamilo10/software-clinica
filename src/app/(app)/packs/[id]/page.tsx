import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { disponibles, getPackVendido } from "@/lib/packs";
import { agendarSerie, anularPack } from "@/lib/packs-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { EstadoBadge, Field } from "@/components/ui";
import { PackProgreso } from "@/components/pack-progreso";
import { DIAS_CORTOS, fmtFecha, fmtFechaHora, fmtMoneda, fmtVence, hoyISO } from "@/lib/fechas";

export const metadata: Metadata = { title: "Paquete" };

export default async function PackPage({ params, searchParams }: PageProps<"/packs/[id]">) {
  const u = await requerir("packs");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const v = await getPackVendido(Number(id));
  if (!v) notFound();
  const hoy = hoyISO();
  const libres = disponibles({ sesiones: v.v.sesiones, consumidas: v.consumidas, agendadas: v.agendadas });
  const vencido = v.v.venceEn < hoy;
  const n = (k: string) => (typeof sp[k] === "string" ? Number(sp[k]) : 0);
  // Número de sesión (1/10, 2/10…) sin contar las canceladas.
  const numeros = v.sesionesLista.reduce<number[]>((acc, { t }) => [...acc, t.estado === "cancelado" ? 0 : (acc.findLast((x) => x > 0) ?? 0) + 1], []);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
        <Link href={`/pacientes/${v.pacienteId}`} className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand">
          <ArrowLeft size={14} /> {v.paciente}
        </Link>
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">{v.pack}</h1>
          <p className="text-sm text-muted">
            {v.paciente} · {Number(v.v.precio) ? `comprado ${fmtFecha(v.v.vendidoEn)} por ${fmtMoneda(v.v.precio)} (${fmtMoneda(Number(v.v.precio) / v.v.sesiones)} por sesión)` : "comprado antes de usar este software"} ·{" "}
            <span className={vencido ? "font-semibold text-danger" : ""}>
              {fmtVence(v.v.venceEn)}
            </span>
          </p>
        </div>
        {v.v.anulado && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">Paquete anulado: el pago se anuló y las sesiones pendientes se cancelaron.</p>}
        {sp.creadas && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Se agendaron <b>{n("creadas")}</b> sesiones.
            {n("omitidas") > 0 && ` Se saltaron ${n("omitidas")} fechas por festivos, bloqueos u horarios ocupados.`}
            {n("faltan") > 0 && ` Faltaron ${n("faltan")} antes del vencimiento: agéndalas en otro horario.`}
          </p>
        )}

        <div className="card p-5">
          <PackProgreso sesiones={v.v.sesiones} consumidas={v.consumidas} agendadas={v.agendadas} />
          {v.ausentes > 0 && <p className="mt-2 text-xs text-amber-700">{v.ausentes} sesión(es) perdida(s) por inasistencia sin aviso.</p>}
        </div>

        <section className="space-y-4">
          <h2 className="section-title">Sesiones</h2>
          <div className="card p-2">
            {v.sesionesLista.length === 0 && <p className="p-4 text-sm text-muted">Aún no hay sesiones agendadas.</p>}
            {v.sesionesLista.map(({ t, profesional, sede }, i) => {
              const cuenta = t.estado !== "cancelado";
              const numero = numeros[i];
              return (
                <div key={t.id} className={`fila md:grid-cols-[60px_1.4fr_1fr_auto] ${cuenta ? "" : "opacity-50"}`}>
                  <span className="text-sm font-bold text-brand">{cuenta ? `${numero}/${v.v.sesiones}` : "—"}</span>
                  <span className="text-sm font-semibold">{fmtFechaHora(t.inicio)}</span>
                  <span className="truncate text-xs text-muted">
                    {profesional} · {sede}
                  </span>
                  <EstadoBadge estado={t.estado} />
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="space-y-6 xl:pt-10">
        {!v.v.anulado && libres > 0 && !vencido && puede(u.rol, "agendar") && (
          <section className="space-y-4">
            <h2 className="section-title">Agendar sesiones</h2>
            <ActionForm action={agendarSerie} className="card space-y-3 p-4">
              <input type="hidden" name="packVendidoId" value={v.v.id} />
              <Field label="Quién atiende">
                <select name="profesionalId" className="input" defaultValue={v.v.profesionalId ?? ""} required>
                  <option value="" disabled>
                    Elige…
                  </option>
                  {v.terapeutas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre} · {t.especialidad}
                    </option>
                  ))}
                </select>
              </Field>
              <fieldset>
                <legend className="label mb-2">Días de la semana</legend>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6].map((d) => (
                    <label key={d} className="cursor-pointer">
                      <input type="checkbox" name="dias" value={d} defaultChecked={d === 1 || d === 3 || d === 5} className="peer sr-only" />
                      <span className="block rounded-lg bg-well px-2.5 py-1.5 text-xs font-semibold peer-checked:bg-brand peer-checked:text-white">{DIAS_CORTOS[d]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Desde">
                  <input type="date" name="desde" defaultValue={hoy} min={hoy} max={v.v.venceEn} className="input" required />
                </Field>
                <Field label="Hora">
                  <input type="time" name="hora" defaultValue="08:00" step={600} className="input" required />
                </Field>
              </div>
              <Field label={`Cuántas (quedan ${libres})`}>
                <input type="number" name="cantidad" defaultValue={libres} min={1} max={libres} className="input" required />
              </Field>
              <SubmitButton>Agendar serie</SubmitButton>
              <p className="text-[11px] text-muted">Cada fecha respeta horarios, festivos y bloqueos; las que chocan se saltan. Si el paciente autorizó, recibe un recordatorio el día antes de cada sesión.</p>
            </ActionForm>
          </section>
        )}

        <section className="space-y-3 text-[13px] text-muted">
          <p>
            <b className="text-ink">Reglas:</b> la sesión se descuenta al atenderla. Si el paciente <b>no viene sin avisar</b>, la sesión se pierde. Si <b>cancela</b>, la sesión vuelve al
            paquete. Lo que no se use antes del vencimiento se pierde.
          </p>
        </section>

        {!v.v.anulado && v.consumidas === 0 && puede(u.rol, "caja") && (
          <ActionForm action={anularPack} className="space-y-1">
            <input type="hidden" name="id" value={v.v.id} />
            <button className="text-xs font-semibold text-danger hover:underline">Anular paquete y devolver el pago</button>
          </ActionForm>
        )}
      </aside>
    </div>
  );
}

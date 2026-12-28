import Link from "next/link";
import { Building2, CheckCircle2, ShieldCheck, Stethoscope } from "@/components/iconos";
import { getPortal } from "@/lib/portal";
import { reservarOnline } from "@/lib/portal-actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Avatar, Field } from "@/components/ui";
import { DIAS_CORTOS, diaSemana, fmtDiaISO, hoyISO } from "@/lib/fechas";

export default async function ReservarPage({ searchParams }: PageProps<"/reservar">) {
  const sp = await searchParams;
  const n = (k: string) => (typeof sp[k] === "string" ? Number(sp[k]) || undefined : undefined);
  const fecha = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : undefined;
  const { org, sedes, sede, pros, pro, dias, dia } = await getPortal({ sedeId: n("sede"), profesionalId: n("pro"), fecha });

  return (
    <div className="space-y-6">
      <Paso n={1} titulo="Elige la sede" listo={!!sede}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sedes.map((s) => (
            <Link
              key={s.id}
              href={`/reservar?sede=${s.id}`}
              className={`flex items-center gap-3 rounded-xl p-4 transition ${s.id === sede?.id ? "bg-brand text-white" : "bg-white shadow-[var(--shadow-soft)] hover:text-brand"}`}
            >
              <Building2 size={20} />
              <span className="min-w-0">
                <span className="block font-semibold">{s.nombre}</span>
                <span className={`block truncate text-xs ${s.id === sede?.id ? "text-white/80" : "text-muted"}`}>{s.direccion ?? ""}</span>
              </span>
            </Link>
          ))}
        </div>
      </Paso>

      {sede && (
        <Paso n={2} titulo="Elige el profesional" listo={!!pro}>
          {pros.length === 0 && <p className="text-sm text-muted">En esta sede no hay agenda por internet. Llámanos{org?.telefono ? ` al ${org.telefono}` : ""}.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pros.map((p) => (
              <Link
                key={p.id}
                href={`/reservar?sede=${sede.id}&pro=${p.id}`}
                className={`flex items-center gap-3 rounded-xl p-3 transition ${p.id === pro?.id ? "bg-brand text-white" : "bg-white shadow-[var(--shadow-soft)] hover:text-brand"}`}
              >
                <Avatar name={p.nombre} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{p.nombre}</span>
                  <span className={`flex items-center gap-1 text-xs ${p.id === pro?.id ? "text-white/80" : "text-muted"}`}>
                    <Stethoscope size={12} /> {p.especialidad}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Paso>
      )}

      {sede && pro && (
        <ActionForm action={reservarOnline} className="space-y-6">
          <input type="hidden" name="sedeId" value={sede.id} />
          <input type="hidden" name="profesionalId" value={pro.id} />
          {/* Trampa para bots: invisible para personas. */}
          <input name="web" tabIndex={-1} autoComplete="off" className="absolute -left-[9999px]" aria-hidden="true" />

          <Paso n={3} titulo="Elige día y hora" listo={false}>
            {dias.length === 0 ? (
              <p className="text-sm text-muted">No hay horarios libres en las próximas semanas. Llámanos{org?.telefono ? ` al ${org.telefono}` : ""} o elige otro profesional.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {dias.map((d) => {
                    const activo = d.fecha === dia?.fecha;
                    return (
                      <Link
                        key={d.fecha}
                        href={`/reservar?sede=${sede.id}&pro=${pro.id}&fecha=${d.fecha}`}
                        scroll={false}
                        className={`grid min-w-16 shrink-0 place-items-center rounded-xl px-3 py-2 text-center ${activo ? "bg-brand text-white" : "bg-white shadow-[var(--shadow-soft)] hover:text-brand"}`}
                      >
                        <span className="text-[11px]">{d.fecha === hoyISO() ? "Hoy" : DIAS_CORTOS[diaSemana(d.fecha)]}</span>
                        <span className="text-lg font-semibold">{Number(d.fecha.slice(8))}</span>
                        <span className={`text-[10px] ${activo ? "text-white/80" : "text-muted"}`}>{d.libres.length} libres</span>
                      </Link>
                    );
                  })}
                </div>
                {dia && (
                  <fieldset>
                    <legend className="mb-2 text-sm text-muted">{fmtDiaISO(dia.fecha)}</legend>
                    <div className="flex flex-wrap gap-2">
                      {dia.libres.map((h) => (
                        <label key={h} className="cursor-pointer">
                          <input type="radio" name="inicio" value={`${dia.fecha}T${h}`} required className="peer sr-only" />
                          <span className="block rounded-xl bg-white px-4 py-2 text-sm font-semibold shadow-[var(--shadow-soft)] peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                            {h}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>
            )}
          </Paso>

          {dias.length > 0 && (
            <Paso n={4} titulo="Tus datos" listo={false}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Tipo de documento">
                  <select name="tipoDocumento" className="input" defaultValue="CC">
                    <option value="CC">Cédula de ciudadanía</option>
                    <option value="TI">Tarjeta de identidad</option>
                    <option value="CE">Cédula de extranjería</option>
                    <option value="PA">Pasaporte</option>
                    <option value="PT">Permiso por protección temporal</option>
                    <option value="RC">Registro civil</option>
                  </select>
                </Field>
                <Field label="Número de documento *">
                  <input name="documento" className="input" required inputMode="numeric" autoComplete="off" />
                </Field>
                <Field label="Fecha de nacimiento *" hint="Si ya eres paciente, la usamos para confirmar que eres tú.">
                  <input name="fechaNacimiento" type="date" className="input" required max={hoyISO()} />
                </Field>
                <Field label="Nombres *">
                  <input name="nombres" className="input" required autoComplete="given-name" />
                </Field>
                <Field label="Apellidos *">
                  <input name="apellidos" className="input" required autoComplete="family-name" />
                </Field>
                <Field label="Celular *">
                  <input name="telefono" type="tel" className="input" required autoComplete="tel" placeholder="300 123 4567" />
                </Field>
                <Field label="Correo (opcional)">
                  <input name="email" type="email" className="input" autoComplete="email" />
                </Field>
              </div>

              <div className="mt-6 space-y-3 rounded-xl bg-white p-4 text-sm shadow-[var(--shadow-soft)]">
                <label className="flex items-start gap-3">
                  <input type="checkbox" name="aceptaDatos" required className="mt-1" />
                  <span>
                    <b>Autorizo el tratamiento de mis datos personales</b> por {org?.nombre ?? "la clínica"} para agendar y prestar la atención en salud, según la Ley 1581 de
                    2012.
                  </span>
                </label>
                <details className="ml-7">
                  <summary className="cursor-pointer text-xs font-semibold text-brand">Ver qué autorizo</summary>
                  <p className="mt-2 text-xs text-muted">
                        Tus datos (identificación, contacto y los datos de salud que se generen en la atención) se usan sólo para agendar, atenderte, gestionar los pagos
                        de la atención y cumplir obligaciones legales de la historia clínica. No se venden ni se comparten con fines comerciales. Puedes conocer,
                        actualizar, rectificar o pedir la supresión de tus datos, y revocar esta autorización, en cualquier sede o por nuestros canales de contacto.
                    Responsable: {org?.nombre ?? "la clínica"}. Versión 2026-12.
                  </p>
                </details>
                <label className="flex flex-wrap items-center gap-3">
                  <input type="checkbox" name="aceptaRecordatorios" />
                  <span>Quiero recibir la confirmación y un recordatorio el día antes por</span>
                  <select name="canal" className="input h-9 w-auto" defaultValue="whatsapp" aria-label="Medio de los recordatorios">
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">correo</option>
                  </select>
                </label>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                <p className="flex items-center gap-2 text-xs text-muted">
                  <ShieldCheck size={14} /> Recibirás un enlace para confirmar o cancelar tu cita.
                </p>
                <SubmitButton>Reservar cita</SubmitButton>
              </div>
            </Paso>
          )}
        </ActionForm>
      )}
    </div>
  );
}

function Paso({ n, titulo, listo, children }: { n: number; titulo: string; listo: boolean; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold">
        <span className={`grid size-8 place-items-center rounded-full text-sm ${listo ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand"}`}>
          {listo ? <CheckCircle2 size={16} /> : n}
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { BuscadorPaciente } from "@/components/buscador-paciente";
import { NoLeSirve, OfrecerHueco, QuitarEspera } from "@/components/huecos-botones";
import { Check, Phone } from "@/components/iconos";
import { EstadoBtn } from "@/components/turno-botones";
import { Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { requerir } from "@/lib/auth";
import { fmtDiaISO, fmtHora, horaHHMM, hoyISO } from "@/lib/fechas";
import { getHuecosConCandidatos, getPorConfirmar, huecosRecuperados, serviciosActivos } from "@/lib/huecos";
import { agregarEspera } from "@/lib/huecos-actions";
import { requerirSede } from "@/lib/sede";
import { normalizarCelular } from "@/lib/telefono";

export const metadata: Metadata = { title: "Huecos por llenar" };

const cuando = (d: Date) => `${fmtDiaISO(hoyISO(d))} a las ${fmtHora(d)}`;
const wa = (celular: string, texto: string) => `https://wa.me/${celular}?text=${encodeURIComponent(texto)}`;
const saludo = (nombre: string) => `Hola ${nombre.split(" ")[0]}, te escribimos del consultorio de la Dra. Angélica Gnecco.`;
/** Sin nombrar el tratamiento: otra persona puede leer la pantalla del celular. */
const oferta = (nombre: string, d: Date, conCita: boolean) => `${saludo(nombre)} Se liberó un espacio el ${cuando(d)}. ${conCita ? "¿Quieres adelantar tu cita?" : "¿Te sirve?"} Respóndenos y te lo apartamos; se le da a quien primero confirme.`;

export default async function HuecosPage() {
  await requerir("agendar");
  const sede = await requerirSede();
  const [{ huecos, espera }, confirmar, recuperados, servicios] = await Promise.all([getHuecosConCandidatos(sede.id), getPorConfirmar(sede.id), huecosRecuperados(sede.id), serviciosActivos()]);
  return (
    <div className="space-y-8">
      <PageHeader title="Huecos por llenar" subtitle="Cuando alguien cancela o mueve su cita, aquí sale a quién ofrecerle esa hora." />
      {recuperados > 0 && (
        <p>
          En los últimos 30 días se {recuperados === 1 ? "volvió a llenar" : "volvieron a llenar"} <b className="text-success">{recuperados === 1 ? "una hora liberada" : `${recuperados} horas liberadas`}</b>.
        </p>
      )}

      <section className="space-y-4">
        <h2 className="section-title">Horas libres por cancelación ({huecos.length})</h2>
        {huecos.length === 0 && (
          <div className="card">
            <Empty>Nada que llenar en las próximas dos semanas.</Empty>
          </div>
        )}
        {huecos.map((h) => (
          <article key={h.id} className="card overflow-hidden">
            <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 bg-brand-50 px-5 py-3.5">
              <h3 className="text-lg font-semibold first-letter:uppercase">{cuando(h.inicio)}</h3>
              <p className="text-sm text-muted">
                {h.duracion} minutos con {h.profesional}
              </p>
            </header>
            {h.candidatos.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">Nadie por proponer. Anota abajo a quien quiera venir antes.</p>
            ) : (
              <ul className="divide-y divide-line px-5">
                {h.candidatos.map((c) => {
                  const celular = normalizarCelular(c.ficha.telefono);
                  const dia = hoyISO(h.inicio);
                  return (
                    <li key={c.pacienteId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                      <div className="min-w-0 flex-1 basis-60">
                        <Link href={`/pacientes/${c.pacienteId}`} className="font-semibold hover:text-brand">
                          {c.ficha.nombre}
                        </Link>
                        <p className="text-sm text-muted">
                          {c.motivo}.{c.ficha.faltas > 0 && ` Faltó a ${c.ficha.faltas} de ${c.ficha.cerradas} citas este año.`}
                          {c.escrito && " Ya se le escribió."}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <NoLeSirve turnoId={h.id} pacienteId={c.pacienteId} />
                        <Link href={`/agenda/nuevo?paciente=${c.pacienteId}&profesional=${h.profesionalId}&fecha=${dia}&hora=${horaHHMM(h.inicio)}${c.servicioId ? `&servicio=${c.servicioId}` : ""}${c.cita ? `&reprogramar=${c.cita.id}` : ""}`} className="btn-accion">
                          Darle la hora
                        </Link>
                        {!celular ? <span className="text-sm text-muted">Sin celular</span> : c.ficha.autoriza ? <OfrecerHueco turnoId={h.id} pacienteId={c.pacienteId} otraVez={c.escrito} href={wa(celular, oferta(c.ficha.nombre, h.inicio, !!c.cita))} /> : <Llamar celular={celular} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="section-title">Confírmalas por teléfono ({confirmar.length})</h2>
          <p className="text-sm text-muted">Citas de esta semana sin confirmar, de personas que ya han faltado.</p>
        </div>
        <div className="card px-5">
          {confirmar.length === 0 && <Empty>Ninguna esta semana.</Empty>}
          <ul className="divide-y divide-line">
            {confirmar.map((t) => {
              const celular = normalizarCelular(t.telefono);
              return (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link href={`/pacientes/${t.pacienteId}`} className="font-semibold hover:text-brand">
                      {t.paciente}
                    </Link>
                    <p className="text-sm text-muted">
                      <span className="inline-block first-letter:uppercase">{cuando(t.inicio)}</span>. Faltó a {t.faltas} de sus {t.cerradas === 1 ? "citas" : `${t.cerradas} citas`} este año.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <EstadoBtn id={t.id} estado="confirmado" label="Confirmó" icon={<Check size={14} />} />
                    {celular && <Llamar celular={celular} />}
                    {celular && t.autoriza && (
                      <a href={wa(celular, `${saludo(t.paciente)} Tienes cita el ${cuando(t.inicio)}. ¿Nos confirmas que vienes?`)} target="_blank" rel="noopener noreferrer" className="btn-accion">
                        WhatsApp
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="section-title">Quieren venir antes ({espera.length})</h2>
          <p className="text-sm text-muted">Son los primeros a quienes se les ofrece una hora. Al darles una cita salen solos de la lista.</p>
        </div>
        <div className="card space-y-4 p-5">
          <ActionForm action={agregarEspera} limpiar exito="Anotado." className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1.2fr_auto]" key={espera.length}>
            <Field label="Paciente *">
              <BuscadorPaciente required />
            </Field>
            <Field label="Servicio">
              <select name="servicioId" className="input" defaultValue="">
                <option value="">Cualquiera</option>
                {servicios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nota">
              <input name="nota" className="input" maxLength={200} placeholder="Ej. sólo en las mañanas" />
            </Field>
            <SubmitButton>Anotar</SubmitButton>
          </ActionForm>
          {espera.length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {espera.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <Link href={`/pacientes/${e.pacienteId}`} className="font-semibold hover:text-brand">
                      {e.paciente}
                    </Link>
                    <p className="text-sm text-muted">{e.servicio ?? "Cualquier servicio"}{e.nota && `, ${e.nota}`}</p>
                  </div>
                  <QuitarEspera id={e.id} nombre={e.paciente} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

const Llamar = ({ celular }: { celular: string }) => (
  <a href={`tel:+${celular}`} className="btn-accion">
    <Phone size={14} /> Llamar
  </a>
);

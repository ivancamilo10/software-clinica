import { HistoriaReservada } from "@/components/historia-reservada";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requerir } from "@/lib/auth";
import { accesoHC, auditar, auditarLecturaDiferida } from "@/lib/hc";
import { getPaciente } from "@/lib/queries";
import { getDermatologia } from "@/lib/dermatologia";
import { getFotosPaciente } from "@/lib/fotos";
import { agregarSeguimiento, crearLesion, registrarBiopsia, registrarResultadoBiopsia } from "@/lib/dermatologia-actions";
import { ESTADOS_LESION, nombreZona, TECNICAS_BIOPSIA, TIPOS_LESION } from "@/lib/dermatologia-zonas";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Empty, Field, PageHeader } from "@/components/ui";
import { MapaCorporal } from "@/components/mapa-corporal";
import { fmtFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Dermatología" };

export default async function DermatologiaPage({ params }: PageProps<"/pacientes/[id]/dermatologia">) {
  const u = await requerir("historia");
  const { id } = await params;
  const pacienteId = Number(id);
  const [data, acceso] = await Promise.all([getPaciente(pacienteId), accesoHC(u, pacienteId)]);
  if (!data) notFound();
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó abrir la ficha dermatológica sin ser tratante" });
    return (
      <div className="space-y-6">
        <CabeceraPaciente id={pacienteId} u={u} activa="dermatologia" datos={data} acceso={acceso} />
        {acceso.puedeSolicitar && <HistoriaReservada pacienteId={pacienteId} rol={u.rol} seccion="dermatologia" />}
      </div>
    );
  }
  await auditarLecturaDiferida(u, pacienteId, acceso.via);
  const [d, fotos] = await Promise.all([getDermatologia(pacienteId), getFotosPaciente(pacienteId)]);
  const p = data.paciente;

  return (
    <div className="space-y-8">
      <CabeceraPaciente id={p.id} u={u} activa="dermatologia" datos={data} acceso={acceso} />
      <PageHeader title="Ficha dermatológica" subtitle="Mapa corporal, seguimiento de lesiones y biopsias." />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-8">
          <section className="space-y-4">
            <h2 className="section-title">Lesiones ({d.lesiones.length})</h2>
            {d.lesiones.length === 0 && (
              <div className="card p-2">
                <Empty>Sin lesiones registradas. Toca la zona en el cuerpo para agregar la primera.</Empty>
              </div>
            )}
            {d.lesiones.map(({ l, seguimientos, biopsias }) => (
              <article key={l.id} className="card space-y-3 p-5">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">
                      {l.tipo} · {nombreZona(l.zona)}
                    </h3>
                    <p className="text-sm text-muted">{l.descripcion}</p>
                    {l.presuntivo && <p className="text-xs">Presuntivo: <b>{l.presuntivo}</b></p>}
                  </div>
                  <span className="pill bg-well text-ink">{ESTADOS_LESION[l.estado as keyof typeof ESTADOS_LESION]}</span>
                </header>

                <ol className="space-y-2 border-l-2 border-line pl-4 text-sm">
                  {seguimientos.map(({ s, autor }) => (
                    <li key={s.id}>
                      <p className="text-xs text-muted">
                        {fmtFechaHora(s.fecha)} · {autor ?? "—"}
                        {s.tamanoMm && <b className="ml-2 text-ink">{Number(s.tamanoMm)} mm</b>}
                      </p>
                      <p>{s.nota}</p>
                      {s.fotoId && (
                        // eslint-disable-next-line @next/next/no-img-element -- miniatura protegida por sesión
                        <img src={`/api/fotos/${s.fotoId}?m=1`} alt={`Foto del control ${s.id}`} className="mt-1 h-20 w-auto rounded-lg border border-line" />
                      )}
                    </li>
                  ))}
                </ol>

                {biopsias.map((b) => (
                  <p key={b.id} className="rounded-lg bg-well/60 px-3 py-2 text-xs">
                    Biopsia {b.tecnica} · {b.estado === "pendiente" ? <b className="text-amber-700">pendiente de resultado</b> : <b>resultado recibido</b>}
                  </p>
                ))}

                <details className="rounded-xl bg-well/50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">Agregar control</summary>
                  <ActionForm action={agregarSeguimiento} className="mt-3 space-y-3">
                    <input type="hidden" name="lesionId" value={l.id} />
                    <Field label="Nota del control (dermatoscopia, evolución)">
                      <textarea name="nota" rows={2} className="input h-auto py-3" required maxLength={1500} />
                    </Field>
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Tamaño (mm)">
                        <input name="tamanoMm" type="number" min={0} step="0.1" className="input" />
                      </Field>
                      <Field label="Estado">
                        <select name="estado" className="input" defaultValue={l.estado}>
                          {Object.entries(ESTADOS_LESION).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Foto">
                        <select name="fotoId" className="input" defaultValue="">
                          <option value="">Sin foto</option>
                          {fotos.map((f) => (
                            <option key={f.id} value={f.id}>#{f.id} · {fmtFechaHora(f.fecha)}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <SubmitButton>Guardar control</SubmitButton>
                  </ActionForm>
                </details>
              </article>
            ))}
          </section>

          <section className="space-y-4">
            <h2 className="section-title">Biopsias ({d.biopsias.length})</h2>
            <div className="card space-y-3 p-4">
              {d.biopsias.length === 0 && <Empty>Sin biopsias.</Empty>}
              {d.biopsias.map((b) => (
                <div key={b.id} className="rounded-xl bg-well/60 p-3 text-sm">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {TECNICAS_BIOPSIA[b.tecnica as keyof typeof TECNICAS_BIOPSIA]} · {b.sitio}
                    </span>
                    <span className={`pill ${b.estado === "pendiente" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{b.estado === "pendiente" ? "Pendiente" : "Recibida"}</span>
                  </p>
                  <p className="text-xs text-muted">
                    Tomada {fmtFechaHora(b.tomadaEn)}
                    {b.laboratorio && ` · ${b.laboratorio}`}
                  </p>
                  {b.resultado && <p className="mt-2 whitespace-pre-line">{b.resultado}</p>}
                  {b.estado === "pendiente" && (
                    <ActionForm action={registrarResultadoBiopsia} className="mt-3 space-y-2">
                      <input type="hidden" name="id" value={b.id} />
                      <textarea name="resultado" rows={3} className="input h-auto py-3" placeholder="Resultado de patología" required maxLength={4000} />
                      <SubmitButton>Registrar resultado</SubmitButton>
                    </ActionForm>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="space-y-4">
            <h2 className="section-title">Nueva lesión</h2>
            <ActionForm action={crearLesion} className="card space-y-4 p-4">
              <input type="hidden" name="pacienteId" value={pacienteId} />
              <MapaCorporal conteo={d.conteo} nombre="zona" />
              <Field label="Tipo de lesión">
                <select name="tipo" className="input" defaultValue="Mácula">
                  {TIPOS_LESION.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Descripción (color, bordes, superficie)">
                <textarea name="descripcion" rows={3} className="input h-auto py-3" required maxLength={1500} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Impresión diagnóstica">
                  <input name="presuntivo" className="input" maxLength={160} />
                </Field>
                <Field label="Tamaño (mm)">
                  <input name="tamanoMm" type="number" min={0} step="0.1" className="input" />
                </Field>
              </div>
              <SubmitButton>Registrar lesión</SubmitButton>
            </ActionForm>
          </section>

          <section className="space-y-4">
            <h2 className="section-title">Registrar biopsia</h2>
            <ActionForm action={registrarBiopsia} className="card space-y-3 p-4">
              <input type="hidden" name="pacienteId" value={pacienteId} />
              <Field label="Lesión (opcional)">
                <select name="lesionId" className="input" defaultValue="">
                  <option value="">Sin lesión asociada</option>
                  {d.lesiones.map(({ l }) => (
                    <option key={l.id} value={l.id}>
                      {l.tipo} · {nombreZona(l.zona)}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Técnica">
                  <select name="tecnica" className="input" defaultValue="punch">
                    {Object.entries(TECNICAS_BIOPSIA).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Sitio">
                  <input name="sitio" className="input" required maxLength={120} placeholder="Ej. Mejilla derecha" />
                </Field>
              </div>
              <Field label="Laboratorio de patología">
                <input name="laboratorio" className="input" maxLength={120} />
              </Field>
              <SubmitButton>Registrar biopsia</SubmitButton>
            </ActionForm>
          </section>
        </aside>
      </div>
    </div>
  );
}

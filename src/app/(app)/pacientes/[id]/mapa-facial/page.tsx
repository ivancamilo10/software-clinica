import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, gt } from "drizzle-orm";
import { AplicacionVista } from "@/components/aplicacion-vista";
import { CabeceraPaciente, PestanasPaciente } from "@/components/ficha-paciente";
import { HistoriaReservada } from "@/components/historia-reservada";
import { AlertTriangle } from "@/components/iconos";
import { MapaFacial } from "@/components/mapa-facial";
import { Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { db, schema } from "@/db";
import { anularAplicacion, cambiarRetoque, enviarPasaporte } from "@/lib/aplicaciones-actions";
import { getAplicaciones, insumosConLotes, recibeWhatsapp } from "@/lib/aplicaciones";
import { requerir } from "@/lib/auth";
import { fmtDiaISO, hoyISO, rangoDia } from "@/lib/fechas";
import { accesoHC, auditar, auditarLecturaDiferida } from "@/lib/hc";
import { sinAlergias } from "@/lib/hc-legal";
import { atiende } from "@/lib/permisos";
import { getPaciente } from "@/lib/queries";
import { requerirSede } from "@/lib/sede";

export const metadata: Metadata = { title: "Mapa facial" };

export default async function MapaPacientePage({ params, searchParams }: PageProps<"/pacientes/[id]/mapa-facial">) {
  const u = await requerir("historia");
  const [{ id }, { firmada }] = await Promise.all([params, searchParams]);
  const pacienteId = Number(id);
  const [data, acceso] = await Promise.all([getPaciente(pacienteId), accesoHC(u, pacienteId)]);
  if (!data) notFound();
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó abrir el mapa facial sin ser tratante" });
    return (
      <div className="space-y-6">
        <CabeceraPaciente id={pacienteId} u={u} activa="mapa-facial" />
        {acceso.puedeSolicitar && <HistoriaReservada pacienteId={pacienteId} rol={u.rol} seccion="mapa-facial" />}
      </div>
    );
  }
  await auditarLecturaDiferida(u, pacienteId, acceso.via);
  const p = data.paciente;
  const edita = atiende(u);
  const hoy = hoyISO();
  const cf = schema.consentimientosFirmados;
  const [aplicaciones, insumos, avisa, [permiso]] = await Promise.all([
    getAplicaciones(pacienteId),
    edita ? requerirSede().then((s) => insumosConLotes(s.id)) : [],
    recibeWhatsapp(pacienteId),
    db
      .select({ id: cf.id })
      .from(cf)
      .where(and(eq(cf.pacienteId, pacienteId), eq(cf.tipo, "procedimiento"), eq(cf.decision, "acepta"), gt(cf.fecha, rangoDia(hoy).inicio)))
      .orderBy(desc(cf.fecha))
      .limit(1),
  ]);
  const ultima = aplicaciones.find((f) => !f.anulacion);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <PestanasPaciente id={p.id} rol={u.rol} activa="mapa-facial" />
        <PageHeader title={`Mapa facial de ${p.nombres} ${p.apellidos}`} subtitle="Marca dónde, cuánto y de qué lote. El sistema suma; la dosis la decides tú." />
        {firmada && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">Aplicación firmada y guardada en la historia clínica.</p>}
        {p.alergias && !sinAlergias(p.alergias) && (
          <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-danger">
            <AlertTriangle size={16} className="shrink-0" /> Alergias: {p.alergias}
          </p>
        )}
        {edita && !permiso && (
          <p className="rounded-xl bg-oro-50 px-4 py-3 text-sm">
            Hoy no ha firmado un consentimiento de procedimiento.{" "}
            <Link href={`/pacientes/${p.id}/consentimiento`} className="font-semibold text-brand hover:underline">
              Firmarlo ahora
            </Link>
          </p>
        )}
      </div>

      {edita && <MapaFacial key={aplicaciones[0]?.a.id ?? 0} pacienteId={pacienteId} insumos={insumos} ultima={ultima?.contenido} avisa={avisa} hoy={hoy} />}

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Aplicaciones anteriores</h2>
        {ultima && (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0 flex-1 basis-72">
              <h3 className="font-semibold">Pasaporte estético</h3>
              <p className="text-sm text-muted">Para que {p.nombres.split(" ")[0]} lo lleve en el celular: qué producto tiene, dónde y de qué lote.</p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <a href={`/pacientes/${p.id}/pasaporte/pdf`} className="btn-ghost">
                Descargar PDF
              </a>
              {edita && avisa && (
                <ActionForm action={enviarPasaporte} exito="Listo, quedó enviado.">
                  <input type="hidden" name="pacienteId" value={p.id} />
                  <SubmitButton>Enviar por WhatsApp</SubmitButton>
                </ActionForm>
              )}
            </div>
          </div>
        )}
        {aplicaciones.length === 0 && <p className="card p-5 text-muted">Todavía no hay aplicaciones. La primera que firmes aparecerá aquí, con sus zonas, cantidades y lotes.</p>}
        <div className="grid items-start gap-5 2xl:grid-cols-2">
          {aplicaciones.map((f) => {
            const abierto = f.retoque && f.retoque.estado !== "cancelado" ? f.retoque : null;
            return (
              <AplicacionVista key={f.a.id} f={f}>
                {!f.anulacion && (
                  <div className="space-y-3 border-t border-line pt-4">
                    <p className="text-sm">
                      {abierto ? (
                        <>
                          Retoque: <b>{fmtDiaISO(abierto.fecha)}</b>
                          {abierto.estado === "avisado" && (abierto.simulado ? ". Aviso procesado en modo de prueba." : ". Ya le escribimos.")}
                        </>
                      ) : (
                        "Sin fecha de retoque."
                      )}
                    </p>
                    {edita && (
                      <div className="flex flex-wrap items-start gap-2">
                        <details className="min-w-0">
                          <summary className="btn-accion list-none">{abierto ? "Cambiar fecha" : "Poner fecha"}</summary>
                          <ActionForm action={cambiarRetoque} className="mt-3 space-y-3 rounded-xl bg-well p-4">
                            <input type="hidden" name="id" value={f.a.id} />
                            <Field label="Nueva fecha (vacía para quitarla)">
                              <input type="date" name="retoque" defaultValue={abierto?.fecha ?? ""} className="input" />
                            </Field>
                            <SubmitButton>Guardar fecha</SubmitButton>
                          </ActionForm>
                        </details>
                        <details className="min-w-0">
                          <summary className="btn-accion list-none">Anular</summary>
                          <ActionForm action={anularAplicacion} className="mt-3 space-y-3 rounded-xl bg-well p-4">
                            <input type="hidden" name="id" value={f.a.id} />
                            <Field label="¿Por qué se anula?">
                              <textarea name="motivo" rows={2} maxLength={300} required className="input" />
                            </Field>
                            <p className="text-[13px] text-muted">No se borra: queda en la historia marcada como anulada.</p>
                            <SubmitButton>Anular aplicación</SubmitButton>
                          </ActionForm>
                        </details>
                      </div>
                    )}
                  </div>
                )}
              </AplicacionVista>
            );
          })}
        </div>
      </section>
    </div>
  );
}

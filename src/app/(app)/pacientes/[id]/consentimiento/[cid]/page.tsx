import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, ArrowLeft, ShieldCheck, Printer } from "@/components/iconos";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { getConsentimiento } from "@/lib/consentimientos";
import { fmtFechaHora } from "@/lib/fechas";
import { BotonImprimir } from "@/components/boton-imprimir";
import { EnviarConsentimiento } from "@/components/solicitud-pendiente";
import { pdfConsentimiento } from "@/lib/solicitudes";
import { puede } from "@/lib/permisos";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui";
import { revocarConsentimiento } from "@/lib/consentimientos-actions";
import { fotosDeConsentimiento } from "@/lib/consentimiento-fotos";
import { AnexoFotos } from "@/components/anexo-fotos";

export const metadata: Metadata = { title: "Consentimiento firmado" };

export default async function ConsentimientoFirmadoPage({ params }: PageProps<"/pacientes/[id]/consentimiento/[cid]">) {
  const u = await requerir("verConsentimientos");
  const firma = puede(u.rol, "consentimientos");
  const { id, cid } = await params;
  const [c, [org]] = await Promise.all([getConsentimiento(Number(cid), Number(id)), db.select().from(schema.organizacion).limit(1)]);
  if (!c) notFound();
  const verFotos = puede(u.rol, "fotos");
  const [pdfId, fotos] = await Promise.all([pdfConsentimiento(c.id, u.id), verFotos ? fotosDeConsentimiento(c) : null]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 print:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/pacientes/${c.pacienteId}`} className="btn-ghost">
          <ArrowLeft size={15} /> Volver a la ficha
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {c.tipo === "imagenes" && c.decision === "acepta" && puede(u.rol, "fotos") && (
            <Link href={`/fotos?paciente=${c.pacienteId}`} className="btn-primary">
              Tomar las fotos
            </Link>
          )}
          {c.tipo === "difusion" && c.decision === "acepta" && puede(u.rol, "fotos") && (
            <Link href={`/pacientes/${c.pacienteId}/fotos`} className="btn-primary">
              Ir a sus fotos
            </Link>
          )}
          {pdfId && (
            <a href={`/documentos/${pdfId}?descargar`} className="btn-ghost">
              {fotos?.grupos.length ? "PDF firmado" : "Descargar PDF"}
            </a>
          )}
          {!!fotos?.grupos.length && (
            <a href={`/pacientes/${c.pacienteId}/consentimiento/${c.id}/con-fotos`} className="btn-ghost">
              PDF con fotos
            </a>
          )}
          {firma && <EnviarConsentimiento id={c.id} />}
          {pdfId && !c.revocatoria ? (
            // El PDF, y no la pantalla: al imprimir una página, el navegador le agrega su dirección web al pie.
            <a href={fotos?.grupos.length ? `/pacientes/${c.pacienteId}/consentimiento/${c.id}/con-fotos?ver` : `/documentos/${pdfId}`} target="_blank" rel="noreferrer" className="btn-primary">
              <Printer size={16} /> Imprimir
            </a>
          ) : (
            <BotonImprimir />
          )}
        </div>
      </div>

      <header className="border-b-2 border-ink pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo estático para impresión */}
        <img src="/logo.png" alt="" className="mb-2 h-16 w-auto" />
        <p className="text-lg font-bold tracking-tight">{org?.nombre ?? "Dra. Angélica Gnecco"}</p>
        <p className="text-xs text-muted">{[org?.nit && `NIT ${org.nit}`, org?.direccion, org?.telefono].filter(Boolean).join(" · ")}</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">{c.titulo}</h1>
        <p className="text-xs text-muted">
          Versión {c.version} · {fmtFechaHora(c.fecha)}
        </p>
      </header>

      <p
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold print:border ${c.decision === "acepta" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-danger"}`}
      >
        {c.decision === "acepta" ? "El paciente ACEPTA" : "El paciente NO ACEPTA (disentimiento)"}
        {c.procedimiento && ` · ${c.procedimiento}`}
      </p>

      {c.revocatoria && (
        <p className="rounded-xl border border-danger bg-rose-50 px-4 py-3 text-sm font-semibold text-danger print:bg-transparent">
          REVOCADO el {fmtFechaHora(c.revocatoria.fecha)} a solicitud de {c.revocatoria.solicitante}
          {c.revocatoria.motivo && `. Motivo: ${c.revocatoria.motivo}`}
        </p>
      )}

      <article className="whitespace-pre-line text-[14px] leading-relaxed">{c.texto}</article>

      <section className="break-inside-avoid space-y-3 border-t border-line pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen de firma en data URL, no hay nada que optimizar */}
        <img src={c.firma} alt={`Firma de ${c.firmanteNombre}`} className="h-28 w-auto max-w-full rounded-lg border border-line bg-white" />
        <p className="text-sm">
          <span className="font-semibold">{c.firmanteNombre}</span> · documento {c.firmanteDocumento}
          <br />
          <span className="text-muted">{c.firmanteRelacion === "paciente" ? "Firma el paciente" : `Firma como representante (${c.parentesco})`}</span>
        </p>
      </section>

      {fotos && <AnexoFotos consentimiento={c} fotos={fotos} edita={firma} />}

      {firma && c.decision === "acepta" && !c.revocatoria && (
        <details className="card p-4 print:hidden">
          <summary className="cursor-pointer text-sm font-semibold text-danger">Revocar este consentimiento</summary>
          <ActionForm action={revocarConsentimiento} className="mt-4 space-y-4">
            <input type="hidden" name="consentimientoId" value={c.id} />
            <Field label="Quién pide la revocatoria">
              <input name="solicitante" className="input" defaultValue={c.firmanteNombre} required />
            </Field>
            <Field label="Motivo (opcional)">
              <textarea name="motivo" className="input min-h-20" />
            </Field>
            <p className="text-xs text-muted">La revocatoria queda registrada de forma permanente. El documento firmado se conserva.</p>
            <SubmitButton>Registrar revocatoria</SubmitButton>
          </ActionForm>
        </details>
      )}

      <footer className={`${c.integro ? "print:hidden" : ""} space-y-1 border-t border-line pt-3 text-[11px] text-muted`}>
        <p className={`flex items-center gap-1.5 font-semibold ${c.integro ? "text-emerald-700" : "text-danger"}`}>
          {c.integro ? <ShieldCheck size={12} /> : <AlertTriangle size={12} />}
          {c.integro ? "Documento íntegro: la huella coincide con su contenido." : "¡Alterado! La huella no coincide con el contenido del documento."}
        </p>
        <p className="break-all">Huella SHA-256: {c.huella}</p>
        <p>
          {c.medio === "enlace" ? "Firmado por el paciente desde su enlace personal" : `Registrado por ${c.registradoPor ?? "—"}`}
          {c.ip ? `, IP ${c.ip}` : ""}
        </p>
      </footer>
    </div>
  );
}

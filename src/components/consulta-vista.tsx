import { AlertTriangle, ShieldCheck } from "@/components/iconos";
import { fmtFechaHora } from "@/lib/fechas";
import { CAUSAS_EXTERNAS, CAMPOS_ANTECEDENTES, etiqueta, FINALIDADES, imc, leerAnamnesis, leerAntecedentesHC, leerExamenFisico, TIPOS_DIAGNOSTICO } from "@/lib/hc-plantilla";
import type { getHistoria } from "@/lib/hc";

export type FilaHistoria = Awaited<ReturnType<typeof getHistoria>>[number];

function Bloque({ t, v }: { t: string; v?: string | null }) {
  if (!v) return null;
  return (
    <div className="break-inside-avoid">
      <dt className="label">{t}</dt>
      <dd className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed">{v}</dd>
    </div>
  );
}

function Vital({ k, v }: { k: string; v: string | null }) {
  if (!v) return null;
  return (
    <span className="rounded-lg bg-well px-2.5 py-1 text-xs">
      <span className="text-muted">{k} </span>
      <span className="font-semibold">{v}</span>
    </span>
  );
}

/**
 * Una consulta de la historia clínica con la estructura del documento profesional:
 * motivo → enfermedad actual → antecedentes → revisión por sistemas → signos vitales → examen físico →
 * análisis → diagnósticos → plan (tratamiento, fórmula, órdenes, incapacidad, remisión, recomendaciones, control).
 * Muestra sólo las secciones que tienen contenido.
 */
export function ConsultaVista({ fila, children }: { fila: FilaHistoria; children?: React.ReactNode }) {
  const { c, folio, profesional, registro, especialidad, integra, enmiendas } = fila;
  const peso = c.peso ? Number(c.peso) : null;
  const valorImc = imc(peso, c.talla);
  const pa = c.presionSistolica || c.presionDiastolica ? `${c.presionSistolica ?? "—"}/${c.presionDiastolica ?? "—"} mmHg` : null;
  const hayVitales = pa || c.frecuenciaCardiaca || c.frecuenciaRespiratoria || c.temperatura || c.saturacion || peso || c.talla;
  const tipoDx = etiqueta(TIPOS_DIAGNOSTICO, c.tipoDiagnostico);
  const finalidad = etiqueta(FINALIDADES, c.finalidad);
  const causa = etiqueta(CAUSAS_EXTERNAS, c.causaExterna);
  const hayPlan = c.tratamiento || c.receta || c.ordenes || c.incapacidadDias || c.remision || c.recomendaciones || c.control;
  const antecedentes = leerAntecedentesHC(c.antecedentes);
  const examen = leerExamenFisico(c.examenFisico);
  const anamnesis = leerAnamnesis(c.anamnesis);

  return (
    <article className="card break-inside-avoid-page p-5 print:rounded-none print:shadow-none print:ring-0 sm:p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[17px] font-semibold">{c.motivo}</h3>
        <time className="text-xs font-medium text-muted">{fmtFechaHora(c.fecha)}</time>
      </header>
      <p className="text-xs text-muted">
        {profesional} · {especialidad}
      </p>
      <p
        className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${integra ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-danger"}`}
        title={c.huella ? `Huella SHA-256: ${c.huella}` : undefined}
      >
        {integra ? <ShieldCheck size={12} /> : <AlertTriangle size={12} />}
        {integra ? `Firmada por ${c.autorNombre ?? profesional}${(c.autorRegistro ?? registro) ? ` (${c.autorRegistro ?? registro})` : ""} · ${c.firmadaEn ? fmtFechaHora(c.firmadaEn) : ""}` : "¡Alterada! El contenido no coincide con la firma"}
      </p>

      <dl className="mt-4 space-y-4">
        <Bloque t="Acompañante" v={c.acompanante} />
        <Bloque t="Enfermedad actual" v={c.enfermedadActual} />
        <Bloque t="Anamnesis" v={anamnesis.anamnesis} />
        {CAMPOS_ANTECEDENTES.map(([etiqueta, campo]) => <Bloque key={campo} t={etiqueta} v={antecedentes[campo]} />)}
        <Bloque t="Otros antecedentes" v={antecedentes.otros} />
        <Bloque t="Revisión por sistemas" v={c.revisionSistemas} />

        {hayVitales && (
          <div className="break-inside-avoid">
            <dt className="label">Signos vitales</dt>
            <dd className="mt-1.5 flex flex-wrap gap-1.5">
              <Vital k="Presión arterial" v={pa} />
              <Vital k="Frecuencia cardíaca" v={c.frecuenciaCardiaca ? `${c.frecuenciaCardiaca} por minuto` : null} />
              <Vital k="Frecuencia respiratoria" v={c.frecuenciaRespiratoria ? `${c.frecuenciaRespiratoria} por minuto` : null} />
              <Vital k="Temperatura" v={c.temperatura ? `${c.temperatura} °C` : null} />
              <Vital k="Saturación de oxígeno" v={c.saturacion ? `${c.saturacion}%` : null} />
              <Vital k="Peso" v={peso ? `${peso} kg` : null} />
              <Vital k="Talla" v={c.talla ? `${c.talla} cm` : null} />
              <Vital k="Índice de masa corporal" v={valorImc ? `${valorImc.valor.toFixed(1)} · ${valorImc.categoria}` : null} />
            </dd>
          </div>
        )}

        <Bloque t="Evaluación general del estado de salud." v={examen.evaluacionGeneral} />
        <Bloque t="Análisis detallado de la zona a tratar." v={examen.analisisZona} />
        <Bloque t="Otros hallazgos del examen físico" v={examen.otros} />
        <Bloque t="Expectativas y deseos del paciente" v={anamnesis.expectativas} />
        <Bloque t="Evolución" v={c.evolucion} />
        <Bloque t="Análisis" v={c.analisis} />

        {(c.diagnostico || c.diagnosticosRelacionados) && (
          <div className="break-inside-avoid">
            <dt className="label">Diagnóstico</dt>
            <dd className="mt-1.5 space-y-1.5">
              {c.diagnostico && (
                <p className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 px-2.5 py-1 text-[13px] font-semibold text-brand">
                  {c.codigoCie10 && <span className="font-bold">{c.codigoCie10}</span>} {c.diagnostico}
                </p>
              )}
              {(tipoDx || finalidad || causa) && <p className="text-xs text-muted">{[tipoDx, finalidad && `Finalidad: ${finalidad}`, causa && `Causa: ${causa}`].filter(Boolean).join(" · ")}</p>}
              {c.diagnosticosRelacionados && <p className="whitespace-pre-line text-[13px]">{c.diagnosticosRelacionados}</p>}
            </dd>
          </div>
        )}

        {hayPlan && (
          <div className="space-y-4 rounded-xl bg-well/70 p-4 print:bg-transparent print:p-0 print:pt-2">
            <p className="font-semibold">Plan</p>
            <Bloque t="Tratamiento e indicaciones" v={c.tratamiento} />
            <Bloque t="Fórmula médica" v={c.receta} />
            <Bloque t="Exámenes y procedimientos solicitados" v={c.ordenes} />
            {c.incapacidadDias && <Bloque t="Incapacidad" v={`${c.incapacidadDias} día${c.incapacidadDias === 1 ? "" : "s"}`} />}
            <Bloque t="Remisión / interconsulta" v={c.remision} />
            <Bloque t="Recomendaciones y signos de alarma" v={c.recomendaciones} />
            <Bloque t="Control" v={c.control} />
          </div>
        )}
      </dl>

      <footer className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2 border-t border-line pt-3 text-xs text-muted">
        {c.autorFirma && (
          // eslint-disable-next-line @next/next/no-img-element -- firma en data URL
          <img src={c.autorFirma} alt={`Firma de ${c.autorNombre}`} className="h-14 w-auto" />
        )}
        <span>
          Folio {folio}, registro {c.id}. Huella {c.huella?.slice(0, 16)}…{c.iaAsistida && " Redactada con apoyo de IA, revisada y firmada por el profesional."}
        </span>
      </footer>

      {enmiendas.map(({ e, profesional: autor, integra: notaIntegra }) => (
        <div key={e.id} className="mt-4 break-inside-avoid rounded-xl border-l-4 border-amber-400 bg-amber-50/60 p-3 text-[13px] print:bg-transparent">
          <p className="text-xs font-semibold text-amber-800">
            Nota aclaratoria del {fmtFechaHora(e.fecha)}: {e.motivo}
          </p>
          <p className="mt-1 whitespace-pre-line">{e.texto}</p>
          <p className={`mt-2 text-xs ${notaIntegra ? "text-muted" : "font-semibold text-danger"}`}>
            {notaIntegra ? `Firmada por ${e.autorNombre ?? autor}${e.autorRegistro ? `, registro ${e.autorRegistro}` : ""}. Huella ${e.huella?.slice(0, 16)}…` : "¡Alterada! La nota no coincide con su firma."}
          </p>
        </div>
      ))}
      {children}
    </article>
  );
}

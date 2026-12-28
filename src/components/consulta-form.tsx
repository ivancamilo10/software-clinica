"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, Plus } from "@/components/iconos";
import { crearConsulta, editarConsultaPrueba } from "@/lib/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { IaConsulta, type EstadoIA } from "@/components/ia-consulta";
import { codigoCie10De, nombreCie10 } from "@/lib/cie10";
import { CampoCie10, type Dx } from "@/components/buscador-cie10";
import { CAUSAS_EXTERNAS, CAMPOS_ANTECEDENTES, EXAMEN_FISICO_BLANCO, EXAMEN_FISICO_NORMAL, FINALIDADES, imc, leerAntecedentesHC, leerAnamnesis, leerExamenFisico, REVISION_SISTEMAS_NORMAL, TIPOS_DIAGNOSTICO } from "@/lib/hc-plantilla";

type Props = {
  pacienteId: number;
  turnoId?: number;
  motivoInicial?: string;
  antecedentes?: string | null;
  alergias?: string | null;
  ficha: { label: string; valor: string }[];
  consentimientoInformado: boolean;
  /** Último control: sirve para pre-llenar "tipo de diagnóstico" y recordar de qué se trató. */
  profesional: string;
  ia: EstadoIA;
  /** Hay borradores de IA de este médico para este paciente que aún no ha revisado. */
  borradorPendiente: boolean;
  hayCuestionario: boolean;
  /** Consulta de una historia de prueba que se está corrigiendo. */
  edicion?: { id: number; valores: Record<string, string> };
};

const CLAVE = (id: number) => `hc-borrador-${id}`;

/** Campo con etiqueta que no envuelve el contenido en <label> (así los botones de ayuda no activan el campo). */
function Campo({ titulo, ayuda, children, acciones, suelto }: { titulo: string; ayuda?: string; children: React.ReactNode; acciones?: React.ReactNode; suelto?: boolean }) {
  // Con botones dentro, un <label> activaría el campo al pulsarlos: en ese caso va un <div>.
  const Caja = acciones || suelto ? "div" : "label";
  return (
    <Caja className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="label">{titulo}</span>
        {acciones && <span className="flex gap-1.5">{acciones}</span>}
      </div>
      {children}
      {ayuda && <span className="text-[11px] font-medium text-faint">{ayuda}</span>}
    </Caja>
  );
}

function Chip({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md bg-well px-2 py-0.5 text-[11px] font-semibold text-brand transition hover:bg-brand-50">
      {children}
    </button>
  );
}

function Seccion({ n, titulo, sub, children, abierta = true }: { n: number; titulo: string; sub?: string; children: React.ReactNode; abierta?: boolean }) {
  return (
    <details open={abierta} className="card group">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:px-6">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand">{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{titulo}</span>
          {sub && <span className="block text-xs text-muted">{sub}</span>}
        </span>
        <span className="text-xs font-semibold text-faint group-open:hidden">Abrir</span>
      </summary>
      <div className="space-y-4 border-t border-line/60 p-4 sm:p-6">{children}</div>
    </details>
  );
}

export function ConsultaForm({ pacienteId, turnoId, motivoInicial, antecedentes, alergias, ficha, consentimientoInformado, profesional, ia, borradorPendiente, hayCuestionario, edicion }: Props) {
  const formRef = useRef<HTMLDivElement>(null);
  const [pesoTalla, setPesoTalla] = useState<{ peso?: number; talla?: number }>({});
  const [recuperado, setRecuperado] = useState(false);
  const [conIA, setConIA] = useState(borradorPendiente);
  const [cie, setCie] = useState("");
  const [dx, setDx] = useState("");
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const guardando = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const antecedentesBase = leerAntecedentesHC(edicion?.valores.antecedentes ?? antecedentes);
  const examenBase = leerExamenFisico(edicion?.valores.examenFisico);
  const anamnesisBase = leerAnamnesis(edicion?.valores.anamnesis);

  const form = () => formRef.current?.querySelector("form") ?? null;
  const campo = (nombre: string) => form()?.elements.namedItem(nombre) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
  const poner = (nombre: string, valor: string) => {
    const el = campo(nombre);
    if (nombre === "codigoCie10") return setCie(valor);
    if (nombre === "diagnostico") return setDx(valor);
    if (!el) return;
    el.value = valor;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  /* El dictado nunca pisa lo escrito: en textos largos se agrega al final; en campos de una línea sólo si están vacíos. */
  const alDictar = (campos: Record<string, string>) => {
    setConIA(true);
    for (const [nombre, valor] of Object.entries(campos)) {
      const el = campo(nombre);
      if (!el || !valor.trim()) continue;
      if (!el.value.trim()) poner(nombre, valor);
      else if (el instanceof HTMLTextAreaElement) poner(nombre, `${el.value.replace(/\s+$/, "")}\n${valor}`);
    }
  };

  /* Borrador local: si se cierra el navegador o se cae la conexión a mitad de consulta, no se pierde lo escrito. */
  const guardarBorrador = () => {
    const f = form();
    if (!f || edicion) return;
    const datos: Record<string, string> = {};
    for (const [k, v] of new FormData(f).entries()) if (typeof v === "string" && v.trim() && !["pacienteId", "turnoId"].includes(k)) datos[k] = v;
    if (Object.keys(datos).length) localStorage.setItem(CLAVE(pacienteId), JSON.stringify({ en: Date.now(), datos }));
  };

  useEffect(() => {
    // El borrador vive en el navegador, así que se lee después de montar (fuera del render del servidor).
    const restaurar = setTimeout(() => {
      if (edicion) {
        for (const [k, v] of Object.entries(edicion.valores)) if (!["antecedentes", "examenFisico", "anamnesis"].includes(k)) poner(k, v);
        return;
      }
      try {
        const crudo = localStorage.getItem(CLAVE(pacienteId));
        if (!crudo) return;
        const { en, datos } = JSON.parse(crudo) as { en: number; datos: Record<string, string> };
        if (Date.now() - en > 24 * 3_600_000) return localStorage.removeItem(CLAVE(pacienteId));
        for (const [k, v] of Object.entries(datos)) {
          const el = campo(k);
          if (k === "codigoCie10") setCie(v);
          else if (k === "diagnostico") setDx(v);
          else if (k !== "iaRevisada" && el && !el.value) el.value = v; // la revisión de la IA se vuelve a declarar siempre
        }
        setRecuperado(true);
        setPesoTalla({ peso: Number(datos.peso) || undefined, talla: Number(datos.talla) || undefined });
      } catch {
        /* borrador ilegible: se ignora */
      }
    }, 0);
    return () => {
      clearTimeout(restaurar);
      clearTimeout(temporizador.current);
      clearTimeout(guardando.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacienteId]);

  const alEscribir = (e: React.FormEvent<HTMLDivElement>) => {
    const t = e.target as HTMLInputElement;
    if (t.name === "peso" || t.name === "talla") setPesoTalla((p) => ({ ...p, [t.name]: Number(t.value) || undefined }));
    clearTimeout(guardando.current);
    guardando.current = setTimeout(guardarBorrador, 600);
  };

  const alEnviar = () => {
    // Se borra el borrador al enviar; si el servidor devuelve un error (el formulario sigue abierto) se vuelve a guardar.
    clearTimeout(guardando.current);
    if (edicion) return;
    localStorage.removeItem(CLAVE(pacienteId));
    temporizador.current = setTimeout(guardarBorrador, 4000);
  };

  const elegirDx = (d: Dx) => {
    setCie(d.codigo);
    setDx(d.nombre.slice(0, 200));
  };

  const [relacionado, setRelacionado] = useState("");
  const agregarRelacionado = (d?: Dx) => {
    const linea = d ? `${d.codigo} — ${d.nombre}` : relacionado.trim();
    if (!linea) return;
    const actual = campo("diagnosticosRelacionados")?.value ?? "";
    poner("diagnosticosRelacionados", actual ? `${actual.replace(/\s+$/, "")}\n${linea}` : linea);
    setRelacionado("");
  };

  const valorImc = imc(pesoTalla.peso, pesoTalla.talla);

  return (
    <div
      ref={formRef}
      onInput={alEscribir}
      onKeyDown={(e) => {
        // Ctrl/⌘ + Enter guarda sin tocar el ratón.
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          form()?.requestSubmit();
        }
      }}
    >
      {recuperado && (
        <p className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          Se recuperó lo que tenías escrito de esta consulta.
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              localStorage.removeItem(CLAVE(pacienteId));
              location.reload();
            }}
          >
            Empezar de cero
          </button>
        </p>
      )}

      {!edicion && <IaConsulta pacienteId={pacienteId} turnoId={turnoId} estado={ia} alDictar={alDictar} hayCuestionario={hayCuestionario} alDescartar={() => setConIA(false)} conBorrador={conIA} />}

      <ActionForm action={edicion ? editarConsultaPrueba : crearConsulta} className="space-y-4">
        <FormEvents onSubmit={alEnviar} />
        <input type="hidden" name="pacienteId" value={pacienteId} />
        {edicion && <input type="hidden" name="consultaId" value={edicion.id} />}
        {turnoId && <input type="hidden" name="turnoId" value={turnoId} />}

        <Seccion n={1} titulo="Datos del paciente" sub="Información registrada en la ficha">
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {ficha.map((dato) => (
              <div key={dato.label} className="min-w-0">
                <p className="text-xs font-medium text-muted">{dato.label}</p>
                <p className="mt-0.5 break-words text-sm font-semibold">{dato.valor}</p>
              </div>
            ))}
          </div>
          <Link href={`/pacientes/${pacienteId}/editar`} className="btn-ghost inline-flex">
            Editar datos del paciente
          </Link>
        </Seccion>

        <Seccion n={2} titulo="Motivo de consulta" sub={edicion ? "Historia de prueba" : `Atiende ${profesional} · queda firmada al guardar`}>
          <Campo titulo="Motivo de consulta *" ayuda="Con las palabras del paciente.">
            <input name="motivo" className="input" defaultValue={motivoInicial ?? ""} required maxLength={200} autoFocus />
          </Campo>
          <Campo titulo="Enfermedad actual" ayuda="Inicio, evolución, síntomas asociados, tratamientos previos.">
            <textarea name="enfermedadActual" className="input min-h-28" />
          </Campo>
        </Seccion>

        <Seccion n={3} titulo="Antecedentes médicos">
          <div className="grid gap-4 sm:grid-cols-2">
            {CAMPOS_ANTECEDENTES.slice(0, 7).map(([label, name]) => (
              <Campo key={name} titulo={label}>
                <textarea
                  name={name}
                  className="input min-h-20"
                  defaultValue={antecedentesBase[name] || (name === "antecedentesAlergicos" ? alergias ?? "" : "")}
                />
              </Campo>
            ))}
            <Campo titulo="Tratamientos estéticos previos">
              <textarea name="tratamientosEsteticosPrevios" className="input min-h-20" defaultValue={antecedentesBase.tratamientosEsteticosPrevios} />
            </Campo>
            <Campo titulo="Tipo de tratamiento previo">
              <input name="tipoTratamientoPrevio" className="input" defaultValue={antecedentesBase.tipoTratamientoPrevio} maxLength={500} />
            </Campo>
            <Campo titulo="Fecha del tratamiento previo">
              <input name="fechaTratamientoPrevio" className="input" defaultValue={antecedentesBase.fechaTratamientoPrevio} maxLength={100} />
            </Campo>
            <Campo titulo="Resultados del tratamiento previo">
              <textarea name="resultadosTratamientoPrevio" className="input min-h-20" defaultValue={antecedentesBase.resultadosTratamientoPrevio} />
            </Campo>
            <Campo titulo="Otros antecedentes">
              <textarea name="antecedentes" className="input min-h-20" defaultValue={antecedentesBase.otros} />
            </Campo>
          </div>
        </Seccion>

        <Seccion n={4} titulo="Examen físico">
          <Campo titulo="Evaluación general">
            <textarea name="evaluacionGeneral" className="input min-h-24" defaultValue={examenBase.evaluacionGeneral} />
          </Campo>
          <Campo titulo="Análisis de la zona">
            <textarea name="analisisZona" className="input min-h-24" defaultValue={examenBase.analisisZona} />
          </Campo>
          <Campo
            titulo="Otros hallazgos del examen físico"
            acciones={
              <>
                <Chip onClick={() => poner("examenFisico", EXAMEN_FISICO_NORMAL)}>Todo normal</Chip>
                <Chip onClick={() => poner("examenFisico", EXAMEN_FISICO_BLANCO)}>Por sistemas</Chip>
                <Chip onClick={() => poner("examenFisico", "")}>Limpiar</Chip>
              </>
            }
            ayuda="«Todo normal» completa el examen por sistemas para que sólo edites los hallazgos."
          >
            <textarea name="examenFisico" className="input min-h-32" defaultValue={examenBase.otros} />
          </Campo>
        </Seccion>

        <Seccion n={5} titulo="Expectativas del paciente">
          <Campo titulo="Expectativas">
            <textarea name="expectativas" className="input min-h-24" defaultValue={anamnesisBase.expectativas} />
          </Campo>
        </Seccion>

        <Seccion n={6} titulo="Diagnóstico">
          <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
            <Campo suelto titulo="Código CIE-10" ayuda="Escribe el código o el nombre.">
              <CampoCie10
                name="codigoCie10"
                mostrar="codigo"
                aria-label="Código CIE-10"
                className="input uppercase"
                pattern="[A-Za-z][0-9]{2}(\.[0-9]{1,2})?"
                title="Un código como I10 o J06.9"
                valor={cie}
                onValor={(v) => {
                  setCie(v);
                  const nombre = nombreCie10(v);
                  if (nombre && !dx) setDx(nombre);
                }}
                onElegir={elegirDx}
              />
            </Campo>
            <Campo suelto titulo="Diagnóstico principal">
              <CampoCie10
                name="diagnostico"
                mostrar="nombre"
                aria-label="Diagnóstico principal"
                className="input"
                maxLength={200}
                valor={dx}
                onValor={(v) => {
                  setDx(v);
                  const codigo = codigoCie10De(v);
                  if (codigo && !cie) setCie(codigo);
                }}
                onElegir={elegirDx}
              />
            </Campo>
          </div>
          <details className="rounded-lg border border-line/70 p-3">
            <summary className="cursor-pointer text-sm font-semibold">Datos diagnósticos adicionales</summary>
            <div className="mt-4 space-y-4">
              <Campo titulo="Evolución" ayuda="En controles: cómo ha respondido desde la última consulta.">
                <textarea name="evolucion" className="input min-h-20" />
              </Campo>
              <Campo titulo="Análisis / impresión clínica">
                <textarea name="analisis" className="input min-h-24" />
              </Campo>
            </div>
          </details>
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo titulo="Tipo de diagnóstico">
              <select name="tipoDiagnostico" className="input" defaultValue="">
                <option value="">—</option>
                {TIPOS_DIAGNOSTICO.map((t) => (
                  <option key={t.v} value={t.v}>
                    {t.l}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo titulo="Finalidad de la consulta">
              <select name="finalidad" className="input" defaultValue="">
                <option value="">—</option>
                {FINALIDADES.map((t) => (
                  <option key={t.v} value={t.v}>
                    {t.l}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo titulo="Causa externa">
              <select name="causaExterna" className="input" defaultValue="enfermedad_general">
                <option value="">—</option>
                {CAUSAS_EXTERNAS.map((t) => (
                  <option key={t.v} value={t.v}>
                    {t.l}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo suelto titulo="Diagnósticos relacionados" ayuda="Uno por línea. Escribe un código o nombre y pulsa «Agregar».">
            <div className="flex gap-2">
              <div className="flex-1">
                <CampoCie10
                  mostrar="nombre"
                  className="input"
                  placeholder="Buscar diagnóstico…"
                  aria-label="Buscar diagnóstico relacionado"
                  valor={relacionado}
                  onValor={setRelacionado}
                  onElegir={agregarRelacionado}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                      e.preventDefault();
                      agregarRelacionado();
                    }
                  }}
                />
              </div>
              <button type="button" onClick={() => agregarRelacionado()} className="btn-ghost shrink-0">
                <Plus size={15} /> Agregar
              </button>
            </div>
            <textarea name="diagnosticosRelacionados" className="input min-h-20" />
          </Campo>
        </Seccion>

        <Seccion n={7} titulo="Plan de tratamiento">
          <Campo titulo="Procedimientos / tratamiento">
            <textarea name="tratamiento" className="input min-h-24" />
          </Campo>
          <Campo titulo="Recomendaciones pre y post tratamiento">
            <textarea name="recomendaciones" className="input min-h-24" />
          </Campo>
          <Campo titulo="Consentimiento informado" suelto>
            <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm font-semibold ${consentimientoInformado ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
              <span>{consentimientoInformado ? "Consentimiento informado registrado" : "No hay consentimiento informado registrado"}</span>
              {!consentimientoInformado && <Link href={`/pacientes/${pacienteId}/consentimiento`} className="underline">Firmar consentimiento</Link>}
            </div>
          </Campo>
          <details className="rounded-lg border border-line/70 p-3">
            <summary className="cursor-pointer text-sm font-semibold">Indicaciones adicionales</summary>
            <div className="mt-4 space-y-4">
          <Campo titulo="Fórmula médica" ayuda="Medicamento — dosis — frecuencia — duración. Una línea por medicamento.">
            <textarea name="receta" className="input min-h-28" placeholder="Acetaminofén 500 mg — 1 tableta — cada 8 horas — 5 días" />
          </Campo>
          <Campo titulo="Exámenes y procedimientos solicitados">
            <textarea name="ordenes" className="input min-h-20" />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <Campo titulo="Incapacidad (días)">
              <input name="incapacidadDias" type="number" min={1} max={365} inputMode="numeric" className="input" />
            </Campo>
            <Campo titulo="Remisión / interconsulta">
              <input name="remision" className="input" maxLength={2000} placeholder="Especialidad y motivo" />
            </Campo>
          </div>
          <Campo titulo="Control">
            <input name="control" className="input" maxLength={100} placeholder="Ej. Control en 8 días con resultados" />
          </Campo>
            </div>
          </details>
        </Seccion>

        <Seccion n={8} titulo="Información clínica complementaria" abierta={false}>
          <Campo titulo="Acompañante" ayuda="Nombre, parentesco y teléfono. Si vino solo, déjalo vacío.">
            <input name="acompanante" className="input" maxLength={160} />
          </Campo>
          <Campo titulo="Anamnesis" ayuda="Interrogatorio: hábitos, exposición solar, rutina de piel, embarazo o lactancia.">
            <textarea name="anamnesis" className="input min-h-24" defaultValue={anamnesisBase.anamnesis} />
          </Campo>
          <Campo
            titulo="Revisión por sistemas"
            acciones={
              <>
                <Chip onClick={() => poner("revisionSistemas", REVISION_SISTEMAS_NORMAL)}>Todo negativo</Chip>
                <Chip onClick={() => poner("revisionSistemas", "")}>Limpiar</Chip>
              </>
            }
          >
            <textarea name="revisionSistemas" className="input min-h-24" />
          </Campo>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Campo titulo="PA sistólica (mmHg)"><input name="presionSistolica" type="number" inputMode="numeric" className="input" placeholder="120" /></Campo>
            <Campo titulo="PA diastólica (mmHg)"><input name="presionDiastolica" type="number" inputMode="numeric" className="input" placeholder="80" /></Campo>
            <Campo titulo="Frec. cardíaca (lpm)"><input name="frecuenciaCardiaca" type="number" inputMode="numeric" className="input" placeholder="72" /></Campo>
            <Campo titulo="Frec. respiratoria (rpm)"><input name="frecuenciaRespiratoria" type="number" inputMode="numeric" className="input" placeholder="16" /></Campo>
            <Campo titulo="Temperatura (°C)"><input name="temperatura" type="number" step="0.1" inputMode="decimal" className="input" placeholder="36.6" /></Campo>
            <Campo titulo="Saturación O₂ (%)"><input name="saturacion" type="number" inputMode="numeric" className="input" placeholder="98" /></Campo>
            <Campo titulo="Peso (kg)"><input name="peso" type="number" step="0.1" inputMode="decimal" className="input" placeholder="70" /></Campo>
            <Campo titulo="Talla (cm)"><input name="talla" type="number" inputMode="numeric" className="input" placeholder="170" /></Campo>
          </div>
          {valorImc && <p className="rounded-lg bg-well px-3 py-2 text-sm"><span className="font-semibold">IMC {valorImc.valor.toFixed(1)}</span> <span className="text-muted">· {valorImc.categoria}</span></p>}
        </Seccion>

        {conIA && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-oro-50 px-4 py-3 text-sm">
            <input type="checkbox" name="iaRevisada" required className="mt-0.5 size-4" />
            <span>
              <b className="font-semibold">Revisé y corregí lo que sugirió la IA.</b> Lo que firmo es mi criterio profesional. Sin esta revisión, la consulta no se puede guardar.
            </span>
          </label>
        )}

        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-lg bg-card p-3 shadow-[var(--shadow-float)] sm:bottom-4">
          <p className="hidden items-center gap-2 pl-2 text-xs font-medium text-muted md:flex">
            <ClipboardCheck size={15} className="shrink-0 text-brand" />
            <span>
              {edicion ? "Es una historia de prueba: puedes cambiar lo que quieras." : "Al guardar queda firmada: ya no se edita, sólo se aclara con una nota."} <kbd className="rounded bg-well px-1.5 py-0.5 text-[10px] font-semibold">Ctrl</kbd>+<kbd className="rounded bg-well px-1.5 py-0.5 text-[10px] font-semibold">Enter</kbd> guarda.
            </span>
          </p>
          <div className="ml-auto">
            <SubmitButton>{edicion ? "Guardar cambios" : "Guardar consulta"}</SubmitButton>
          </div>
        </div>
      </ActionForm>
    </div>
  );
}

/** Engancha el envío del <form> padre (ActionForm no expone onSubmit). */
function FormEvents({ onSubmit }: { onSubmit: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const f = ref.current?.closest("form");
    if (!f) return;
    f.addEventListener("submit", onSubmit);
    return () => f.removeEventListener("submit", onSubmit);
  }, [onSubmit]);
  return <span ref={ref} hidden />;
}

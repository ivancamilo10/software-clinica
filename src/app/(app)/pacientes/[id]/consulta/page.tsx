import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { getConsentimientosPaciente, tieneAutorizacionDatos } from "@/lib/consentimientos";
import { modoIA } from "@/lib/ia";
import type { Metadata } from "next";
import { AlertTriangle } from "@/components/iconos";
import { accesoHC, auditar, auditarLecturaDiferida } from "@/lib/hc";
import { borradoresSinRevisar } from "@/lib/borradores";
import { resumenHistorial } from "@/lib/resumen";
import { moduloActivo } from "@/lib/plan";
import { PanelResumen } from "@/components/panel-resumen";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { getPaciente, getTurno } from "@/lib/queries";
import { ConsultaForm } from "@/components/consulta-form";
import { edad, fmtFecha } from "@/lib/fechas";
import { ESTADOS_CIVILES, sexoLegible, TIPOS_DOCUMENTO } from "@/lib/hc-legal";
import { separarApellidos } from "@/lib/hc-plantilla";

/** Lo que no está en el formulario. */
const FIJOS = ["id", "pacienteId", "profesionalId", "turnoId", "fecha", "iaAsistida", "autorNombre", "autorRegistro", "autorFirma", "autorUsuarioId", "firmadaEn", "huella"];

export const metadata: Metadata = { title: "Nueva consulta" };

export default async function NuevaConsultaPage({ params, searchParams }: PageProps<"/pacientes/[id]/consulta">) {
  const u = await requerir("consultar");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const turnoId = typeof sp.turno === "string" ? Number(sp.turno) || undefined : undefined;
  const pacienteId = Number(id);
  // Todo en paralelo: una sola espera de red en lugar de cuatro seguidas.
  const [data, acceso, turno, consentimientos, borradores] = await Promise.all([
    getPaciente(pacienteId),
    accesoHC(u, pacienteId),
    turnoId ? getTurno(turnoId) : null,
    getConsentimientosPaciente(pacienteId),
    borradoresSinRevisar(pacienteId, u.id),
  ]);
  const ia = !moduloActivo("ia") ? "sin_plan" : modoIA() === "sin_clave" ? "sin_clave" : (await tieneAutorizacionDatos(pacienteId)) ? "lista" : "sin_autorizacion";
  const conConsentimiento = consentimientos.some((c) => (c.tipo === "atencion" || c.tipo === "procedimiento") && c.decision === "acepta" && !c.revocadoEn);
  if (!data) notFound();
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó registrar una consulta sin ser tratante" });
    forbidden();
  }
  const editar = Number(sp.editar) || 0;
  const [previa] = editar ? await db.select().from(schema.consultas).where(and(eq(schema.consultas.id, editar), eq(schema.consultas.pacienteId, pacienteId))) : [];
  if (editar && (!previa || !data.paciente.esPrueba)) notFound(); // lo firmado de verdad no se edita
  await auditarLecturaDiferida(u, pacienteId, acceso.via, "Resumen del historial al abrir la consulta");
  const p = data.paciente;
  const resumen = await resumenHistorial(p);
  const t = turno && turno.pacienteId === p.id ? turno : null;
  const años = edad(p.fechaNacimiento);
  const [primerApellido, segundoApellido] = separarApellidos(p.apellidos);
  const documento = TIPOS_DOCUMENTO.find((x) => x.v === p.tipoDocumento)?.l ?? p.tipoDocumento;
  const estadoCivil = ESTADOS_CIVILES.find((x) => x.v === p.estadoCivil)?.l ?? p.estadoCivil;
  const fechaNacimiento = p.fechaNacimiento ? fmtFecha(new Date(`${p.fechaNacimiento}T12:00:00-05:00`)) : null;
  const ficha = [
    ["Nombres", p.nombres],
    ["Primer apellido", primerApellido],
    ["Segundo apellido", segundoApellido],
    ["Tipo de documento", documento],
    ["Número de documento", p.documento],
    ["Residen en Colombia", p.resideColombia == null ? null : p.resideColombia ? "Sí reside" : "No reside"],
    ["Ciudad de residencia", p.municipio],
    ["Dirección completa", p.direccion],
    ["Fecha nacimiento", fechaNacimiento],
    ["Estado civil", estadoCivil],
    ["Número de hijos", p.numeroHijos == null ? null : String(p.numeroHijos)],
    ["Sexo", sexoLegible(p.sexo)],
    ["Correo", p.email],
    ["Teléfono", p.telefono],
  ].map(([label, valor]) => ({ label: label!, valor: valor || "Sin dato" }));

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
      <div className="mb-6 space-y-3">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight sm:text-[32px]">
            {previa ? "Editar atención" : "Realizar atención"}
          </h1>
          <p className="mt-1 text-sm font-medium text-muted">
            {p.nombres} {p.apellidos} · {[`${p.tipoDocumento} ${p.documento}`, años != null && `${años} años`, p.grupoSanguineo && `RH ${p.grupoSanguineo}`, data.cobertura ?? "Particular"].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!conConsentimiento && (
          <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <AlertTriangle size={16} /> Sin consentimiento informado vigente. No registres procedimientos sin él.
            <Link href={`/pacientes/${p.id}/consentimiento`} className="underline">
              Firmar ahora
            </Link>
          </p>
        )}
      </div>

      <ConsultaForm pacienteId={p.id} turnoId={t?.id} motivoInicial={t?.motivo ?? undefined} antecedentes={p.antecedentes} alergias={p.alergias} ficha={ficha} consentimientoInformado={conConsentimiento} profesional={u.nombre} ia={ia} borradorPendiente={borradores.length > 0} hayCuestionario={!!resumen.cuestionario} edicion={previa && { id: previa.id, valores: Object.fromEntries(Object.entries(previa).filter(([k]) => !FIJOS.includes(k)).map(([k, v]) => [k, v === null ? "" : String(v)])) }} />
      </div>
      <PanelResumen pacienteId={p.id} r={resumen} iaLista={ia === "lista"} />
    </div>
  );
}

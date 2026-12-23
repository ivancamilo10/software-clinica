import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { accesoHC, auditar, auditarLecturaDiferida, getHistoria } from "@/lib/hc";
import { getPaciente } from "@/lib/queries";
import { edad, fmtFecha, fmtFechaHora } from "@/lib/fechas";
import { ConsultaVista } from "@/components/consulta-vista";
import { BotonImprimirHistoria } from "@/components/boton-imprimir-historia";
import { getConsentimientosPaciente } from "@/lib/consentimientos";

export const metadata: Metadata = { title: "Historia clínica" };

/**
 * Historia clínica completa como documento: encabezado de la institución, identificación del paciente,
 * antecedentes y todas las evoluciones firmadas. Está pensada para imprimir o guardar como PDF.
 */
export default async function HistoriaImpresaPage({ params }: PageProps<"/pacientes/[id]/historia">) {
  const u = await requerir("pacientes");
  const { id } = await params;
  const pacienteId = Number(id);
  const [data, acceso, historia, [org], consentimientos] = await Promise.all([
    getPaciente(pacienteId),
    accesoHC(u, pacienteId),
    getHistoria(pacienteId),
    db.select().from(schema.organizacion).limit(1),
    getConsentimientosPaciente(pacienteId),
  ]);
  if (!data) notFound();
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó abrir la historia clínica completa sin ser tratante" });
    forbidden();
  }
  await auditarLecturaDiferida(u, pacienteId, acceso.via);

  const p = data.paciente;
  const sexo = p.sexo === "F" ? "Femenino" : p.sexo === "M" ? "Masculino" : p.sexo === "O" ? "Otro" : "—";
  const datos: [string, string | null][] = [
    ["Documento", `${p.tipoDocumento} ${p.documento}`],
    ["Fecha de nacimiento", p.fechaNacimiento ? `${fmtFecha(new Date(`${p.fechaNacimiento}T12:00:00-05:00`))} (${edad(p.fechaNacimiento)} años)` : null],
    ["Sexo", sexo],
    ["Grupo sanguíneo", p.grupoSanguineo],
    ["Teléfono", p.telefono],
    ["Dirección", p.direccion],
    ["Afiliación", data.cobertura ?? "Particular"],
    ["N.º de afiliado", p.numeroAfiliado],
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 print:max-w-none print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/pacientes/${p.id}`} className="btn-ghost">
          <ArrowLeft size={15} /> Volver a la ficha
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/pacientes/${p.id}/historia/interoperabilidad`} className="btn-ghost" title="Resumen de atención en formato HL7 FHIR para otras instituciones">
            Exportar para interoperabilidad
          </a>
          <BotonImprimirHistoria pacienteId={p.id} />
        </div>
      </div>

      <header className="border-b-2 border-ink pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo estático para impresión */}
        <img src="/logo.png" alt="" className="mb-2 h-16 w-auto" />
        <p className="text-lg font-bold tracking-tight">{org?.nombre ?? "Dra. Angélica Gnecco"}</p>
        <p className="text-xs text-muted">{[org?.nit && `NIT ${org.nit}`, org?.codigoPrestador && `Cód. prestador ${org.codigoPrestador}`, org?.direccion, org?.telefono].filter(Boolean).join(" · ")}</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">Historia clínica</h1>
        <p className="text-xs text-muted">Impresa el {fmtFechaHora(new Date())} por {u.nombre}</p>
      </header>

      <section className="break-inside-avoid">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Identificación del paciente</h2>
        <p className="mb-2 text-lg font-semibold">
          {p.nombres} {p.apellidos}
        </p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-4">
          {datos.map(([k, v]) => (
            <div key={k}>
              <dt className="label">{k}</dt>
              <dd className="font-medium">{v ?? "—"}</dd>
            </div>
          ))}
        </dl>
        {p.alergias && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-danger print:border print:border-danger print:bg-transparent">Alergias: {p.alergias}</p>
        )}
        {p.antecedentes && (
          <div className="mt-3">
            <p className="label">Antecedentes</p>
            <p className="mt-1 whitespace-pre-line text-[13.5px]">{p.antecedentes}</p>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide">Evoluciones ({historia.length})</h2>
        {historia.length === 0 && <p className="text-sm text-muted">Sin evoluciones registradas.</p>}
        {historia.map((fila) => (
          <ConsultaVista key={fila.c.id} fila={fila} />
        ))}
      </section>

      {consentimientos.length > 0 && (
        <section className="break-inside-avoid">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Consentimientos ({consentimientos.length})</h2>
          <ul className="space-y-1 text-[13px]">
            {consentimientos.map((c) => (
              <li key={c.id}>
                {fmtFechaHora(c.fecha)} · {c.titulo}
                {c.procedimiento && ` (${c.procedimiento})`} · {c.revocadoEn ? `revocado el ${fmtFecha(c.revocadoEn)}` : c.decision === "acepta" ? "aceptado" : "no aceptado"} · firmó {c.firmante}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="border-t border-line pt-3 text-[11px] text-muted">
        Documento reservado (Ley 23 de 1981, Resolución 1995 de 1999, Ley 2015 de 2020 y Resolución 866 de 2021; la vigencia y aplicación de estas normas se valida con la asesoría jurídica de la consulta). Cada evolución está firmada digitalmente; la huella SHA-256 permite verificar que su contenido no fue alterado.
      </footer>
    </div>
  );
}

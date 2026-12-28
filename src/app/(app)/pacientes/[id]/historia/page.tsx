import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "@/components/iconos";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { accesoHC, auditar, auditarLecturaDiferida, getHistoria } from "@/lib/hc";
import { getPaciente } from "@/lib/queries";
import { fmtFecha, fmtFechaHora } from "@/lib/fechas";
import { consentimientoFotos, getFotosPaciente } from "@/lib/fotos";
import { datosFaltantes, identificacion, sinAlergias } from "@/lib/hc-legal";
import { puede } from "@/lib/permisos";
import { paresAntesDespues } from "@/lib/zonas-foto";
import { FotosImpresas } from "@/components/fotos-impresas";
import { AplicacionVista } from "@/components/aplicacion-vista";
import { getAplicaciones } from "@/lib/aplicaciones";
import { getDermatologia } from "@/lib/dermatologia";
import { getMediciones, NOTA_MEDICION } from "@/lib/mediciones";
import { MedicionesLista } from "@/components/mediciones-lista";
import { ESTADOS_LESION, nombreZona } from "@/lib/dermatologia-zonas";
import { ConsultaVista } from "@/components/consulta-vista";
import { BotonImprimirHistoria } from "@/components/boton-imprimir-historia";
import { getConsentimientosPaciente } from "@/lib/consentimientos";
import { CabeceraPaciente } from "@/components/ficha-paciente";

export const metadata: Metadata = { title: "Historia clínica" };

/**
 * Historia clínica completa como documento: encabezado de la institución, identificación del paciente,
 * antecedentes y todas las evoluciones firmadas. Está pensada para imprimir o guardar como PDF.
 */
export default async function HistoriaImpresaPage({ params }: PageProps<"/pacientes/[id]/historia">) {
  const u = await requerir("pacientes");
  const { id } = await params;
  const pacienteId = Number(id);
  const verFotos = puede(u.rol, "fotos");
  const [data, acceso, historia, [org], consentimientos, fotos, aplicaciones, derma, mediciones] = await Promise.all([
    getPaciente(pacienteId),
    accesoHC(u, pacienteId),
    getHistoria(pacienteId),
    db.select().from(schema.organizacion).limit(1),
    getConsentimientosPaciente(pacienteId),
    verFotos ? consentimientoFotos(pacienteId).then((c) => (c ? getFotosPaciente(pacienteId) : [])) : [],
    getAplicaciones(pacienteId),
    getDermatologia(pacienteId),
    getMediciones(pacienteId),
  ]);
  if (!data) notFound();
  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó abrir la historia clínica completa sin ser tratante" });
    forbidden();
  }
  await auditarLecturaDiferida(u, pacienteId, acceso.via);

  const p = data.paciente;
  const datos = identificacion(p);
  const faltan = datosFaltantes(p);
  const pares = paresAntesDespues(fotos);

  return (
    <div className="mx-auto max-w-4xl space-y-6 print:max-w-none print:space-y-4">
      <div className="print:hidden">
        <CabeceraPaciente id={p.id} u={u} activa="historia" datos={data} acceso={acceso} mostrarAcciones={false} />
      </div>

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

      {faltan.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-oro-50 px-4 py-3 text-sm print:hidden">
          <p>
            <b className="font-semibold">Faltan datos que exige la historia clínica:</b> {faltan.join(", ")}.
          </p>
          <Link href={`/pacientes/${p.id}/editar`} className="font-semibold text-brand hover:underline">
            Completar la ficha
          </Link>
        </div>
      )}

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
              <dd className="font-medium">{v ?? "Sin dato"}</dd>
            </div>
          ))}
        </dl>
        {p.alergias && (
          <p className={sinAlergias(p.alergias) ? "mt-3 text-sm" : "mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-danger print:border print:border-danger print:bg-transparent"}>Alergias: {p.alergias}</p>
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

      {(derma.lesiones.length > 0 || derma.biopsias.length > 0) && (
        <section className="space-y-3 text-[13px]">
          <h2 className="text-sm font-bold uppercase tracking-wide">Registro dermatológico</h2>
          {derma.lesiones.toReversed().map(({ l, seguimientos }) => (
            <div key={l.id} className="break-inside-avoid">
              <p className="font-semibold">
                {l.tipo}. {nombreZona(l.zona)} ({ESTADOS_LESION[l.estado as keyof typeof ESTADOS_LESION].toLowerCase()})
              </p>
              <p>{l.descripcion}</p>
              {l.presuntivo && <p>Impresión diagnóstica: {l.presuntivo}</p>}
              <ul className="mt-1 text-muted">
                {seguimientos.map(({ s, autor }) => (
                  <li key={s.id}>
                    {fmtFechaHora(s.fecha)}: {s.nota}
                    {s.tamanoMm && ` (${Number(s.tamanoMm)} mm)`}. {autor}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {derma.biopsias.toReversed().map((b) => (
            <p key={b.id}>
              Biopsia de {b.sitio}, {fmtFecha(b.tomadaEn)}: {b.resultado ?? "pendiente de resultado"}
            </p>
          ))}
        </section>
      )}

      {mediciones.length > 0 && (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wide">Comparación medida de fotos</h2>
          <p className="text-xs text-muted">{NOTA_MEDICION}</p>
          <MedicionesLista mediciones={mediciones.toReversed()} conZona />
        </section>
      )}

      {pares.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide">Registro fotográfico</h2>
          {pares.map((g) => (
            <FotosImpresas key={g.zona} zona={g.zona} antes={g.antes} despues={g.despues} />
          ))}
        </section>
      )}

      {aplicaciones.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide">Aplicaciones faciales ({aplicaciones.length})</h2>
          {aplicaciones.toReversed().map((f) => (
            <AplicacionVista key={f.a.id} f={f} />
          ))}
        </section>
      )}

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
        Documento reservado (Ley 23 de 1981, Ley 1581 de 2012, Ley 2015 de 2020, Resolución 1995 de 1999 modificada por la Resolución 839 de 2017). Cada evolución lleva la firma electrónica de su autor (Ley 527 de 1999); la huella SHA-256 permite comprobar que su contenido no fue alterado. Las correcciones se hacen con notas aclaratorias.
      </footer>
    </div>
  );
}

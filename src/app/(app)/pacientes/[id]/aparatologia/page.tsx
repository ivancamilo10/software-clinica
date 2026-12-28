import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { CabeceraPaciente } from "@/components/ficha-paciente";
import { HistoriaReservada } from "@/components/historia-reservada";
import { FichaAparatologiaForm } from "@/components/ficha-aparatologia-form";
import { PageHeader } from "@/components/ui";
import { db, schema } from "@/db";
import { accesoHC, auditar, auditarLecturaDiferida } from "@/lib/hc";
import { requerir } from "@/lib/auth";
import { getPaciente } from "@/lib/queries";
import { fmtFecha, fmtFechaHora } from "@/lib/fechas";
import { ESTADOS_CIVILES, sexoLegible, TIPOS_DOCUMENTO } from "@/lib/hc-legal";
import { FichaAparatologiaDatosSchema } from "@/lib/ficha-aparatologia";
import { separarApellidos } from "@/lib/hc-plantilla";
import { puede } from "@/lib/permisos";

export const metadata: Metadata = { title: "TT de aparatología" };

export default async function FichaAparatologiaPage({ params }: PageProps<"/pacientes/[id]/aparatologia">) {
  const u = await requerir("historia");
  const { id } = await params;
  const pacienteId = Number(id);
  const [data, acceso] = await Promise.all([getPaciente(pacienteId), accesoHC(u, pacienteId)]);
  if (!data) notFound();

  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó abrir la ficha de tratamiento con aparatología sin ser tratante" });
    return (
      <div className="space-y-6">
        <CabeceraPaciente id={pacienteId} u={u} activa="aparatologia" datos={data} acceso={acceso} />
        {acceso.puedeSolicitar && <HistoriaReservada pacienteId={pacienteId} rol={u.rol} seccion="aparatologia" />}
      </div>
    );
  }

  await auditarLecturaDiferida(u, pacienteId, acceso.via, "Ficha de tratamiento con aparatología");
  const [registro] = await db
    .select({
      datos: schema.fichasAparatologia.datos,
      actualizadoEn: schema.fichasAparatologia.actualizadoEn,
      actualizo: schema.usuarios.nombre,
    })
    .from(schema.fichasAparatologia)
    .leftJoin(schema.usuarios, eq(schema.fichasAparatologia.actualizadoPor, schema.usuarios.id))
    .where(eq(schema.fichasAparatologia.pacienteId, pacienteId));
  const parseada = FichaAparatologiaDatosSchema.safeParse(registro?.datos ?? {});
  if (!parseada.success) throw new Error("La ficha de aparatología contiene datos inválidos.");

  const p = data.paciente;
  const [primerApellido, segundoApellido] = separarApellidos(p.apellidos);
  const identificacion = [
    ["Nombres", p.nombres],
    ["Primer apellido", primerApellido],
    ["Segundo apellido", segundoApellido],
    ["Tipo de documento", TIPOS_DOCUMENTO.find((x) => x.v === p.tipoDocumento)?.l ?? p.tipoDocumento],
    ["Número de documento", p.documento],
    ["Fecha nacimiento", p.fechaNacimiento ? fmtFecha(new Date(`${p.fechaNacimiento}T12:00:00-05:00`)) : null],
    ["Estado civil", ESTADOS_CIVILES.find((x) => x.v === p.estadoCivil)?.l ?? p.estadoCivil],
    ["Número de hijos", p.numeroHijos == null ? null : String(p.numeroHijos)],
    ["Reside en Colombia", p.resideColombia == null ? null : p.resideColombia ? "Sí" : "No"],
    ["Ciudad de residencia", p.municipio],
    ["Dirección", p.direccion],
    ["Sexo", sexoLegible(p.sexo)],
  ].map(([label, valor]) => ({ label: label!, valor: valor || "Sin dato" }));

  return (
    <div className="space-y-6">
      <CabeceraPaciente id={pacienteId} u={u} activa="aparatologia" datos={data} acceso={acceso} />
      <PageHeader title="Ficha de TT con aparatología" subtitle="Valoración y seguimiento del tratamiento." />
      <FichaAparatologiaForm
        pacienteId={pacienteId}
        identificacion={identificacion}
        datos={parseada.data}
        editable={puede(u.rol, "clinico")}
        mostrarPreguntasMujer={p.sexo === "F"}
        actualizado={registro?.actualizadoEn ? fmtFechaHora(registro.actualizadoEn) : null}
        actualizo={registro?.actualizo ?? null}
      />
    </div>
  );
}

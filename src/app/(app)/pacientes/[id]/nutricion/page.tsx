import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { HistoriaReservada } from "@/components/historia-reservada";
import { FichaNutricionalForm } from "@/components/ficha-nutricional-form";
import { PestanasPaciente } from "@/components/ficha-paciente";
import { PageHeader } from "@/components/ui";
import { db, schema } from "@/db";
import { accesoHC, auditar, auditarLecturaDiferida } from "@/lib/hc";
import { requerir } from "@/lib/auth";
import { getPaciente } from "@/lib/queries";
import { fmtFechaHora } from "@/lib/fechas";
import { FichaNutricionalDatosSchema } from "@/lib/ficha-nutricional";
import { puede } from "@/lib/permisos";

export const metadata: Metadata = { title: "Ficha nutricional" };

export default async function FichaNutricionalPage({ params }: PageProps<"/pacientes/[id]/nutricion">) {
  const u = await requerir("historia");
  const { id } = await params;
  const pacienteId = Number(id);
  const [data, acceso] = await Promise.all([getPaciente(pacienteId), accesoHC(u, pacienteId)]);
  if (!data) notFound();

  if (!acceso.ok) {
    await auditar(u, "acceso_denegado", { pacienteId, detalle: "Intentó abrir la ficha nutricional sin ser tratante" });
    return (
      <div className="space-y-6">
        <PestanasPaciente id={pacienteId} rol={u.rol} activa="nutricion" />
        {acceso.puedeSolicitar && <HistoriaReservada pacienteId={pacienteId} rol={u.rol} seccion="nutricion" />}
      </div>
    );
  }

  await auditarLecturaDiferida(u, pacienteId, acceso.via, "Ficha nutricional");
  const [registro] = await db
    .select({
      datos: schema.fichasNutricion.datos,
      actualizadoEn: schema.fichasNutricion.actualizadoEn,
      actualizo: schema.usuarios.nombre,
    })
    .from(schema.fichasNutricion)
    .leftJoin(schema.usuarios, eq(schema.fichasNutricion.actualizadoPor, schema.usuarios.id))
    .where(eq(schema.fichasNutricion.pacienteId, pacienteId));
  const parseada = FichaNutricionalDatosSchema.safeParse(registro?.datos ?? {});
  if (!parseada.success) throw new Error("La ficha nutricional contiene datos inválidos.");
  const p = data.paciente;

  return (
    <div className="space-y-6">
      <PestanasPaciente id={pacienteId} rol={u.rol} activa="nutricion" />
      <PageHeader title="Ficha nutricional" subtitle={`${p.nombres} ${p.apellidos} · valoración y plan nutricional.`} />
      <FichaNutricionalForm
        pacienteId={pacienteId}
        datos={parseada.data}
        editable={puede(u.rol, "clinico")}
        actualizado={registro?.actualizadoEn ? fmtFechaHora(registro.actualizadoEn) : null}
        actualizo={registro?.actualizo ?? null}
      />
    </div>
  );
}

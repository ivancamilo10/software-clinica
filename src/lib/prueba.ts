import "server-only";
import { connection } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ActionState } from "./action-state";

const { pacientes } = schema;

export async function esDePrueba(pacienteId: number) {
  const [p] = await db.select({ v: pacientes.esPrueba }).from(pacientes).where(eq(pacientes.id, pacienteId));
  return !!p?.v;
}

/** El paciente inventado, si está cargado: para mostrar y practicar sin tocar a nadie real. */
export async function pacienteDePrueba() {
  await connection();
  const [p] = await db.select({ id: pacientes.id, nombre: sql<string>`${pacientes.nombres} || ' ' || ${pacientes.apellidos}` }).from(pacientes).where(eq(pacientes.esPrueba, true)).orderBy(pacientes.id).limit(1);
  return p ?? null;
}

/**
 * Borra una historia de práctica con todo lo que tiene. La base sólo lo permite si el paciente nació marcado como de prueba.
 * El orden importa: primero lo que depende de otra cosa.
 */
export async function borrarHistoriaPrueba(id: number): Promise<ActionState> {
  const [cerrados] = (await db.select({ n: sql<number>`count(*)::int` }).from(schema.pagos).innerJoin(schema.cajas, eq(schema.pagos.cajaId, schema.cajas.id)).where(sql`${schema.pagos.pacienteId} = ${id} and ${schema.cajas.cerradaEn} is not null`));
  if (cerrados.n > 0) return { error: "Tiene cobros en una caja que ya se cerró. Borrarla descuadraría ese arqueo." };
  try {
    await db.transaction(async (tx) => {
      const [p] = await tx.select({ v: pacientes.esPrueba }).from(pacientes).where(eq(pacientes.id, id)).for("update");
      if (!p?.v) throw new Error("No es una historia de prueba.");
      const pasos = [
        sql`delete from casos_vitrina where paciente_id = ${id}`,
        sql`delete from lesion_seguimientos where lesion_id in (select id from lesiones where paciente_id = ${id})`,
        sql`delete from biopsias where paciente_id = ${id}`,
        sql`delete from lesiones where paciente_id = ${id}`,
        sql`delete from aplicacion_anulaciones where aplicacion_id in (select id from aplicaciones_faciales where paciente_id = ${id})`,
        sql`delete from retoques where paciente_id = ${id}`,
        sql`delete from aplicaciones_faciales where paciente_id = ${id}`,
        sql`delete from solicitudes_consentimiento where paciente_id = ${id}`,
        sql`delete from fotos_paciente where paciente_id = ${id}`,
        sql`delete from consentimiento_revocatorias where consentimiento_id in (select id from consentimientos_firmados where paciente_id = ${id})`,
        sql`delete from consentimiento_zonas where consentimiento_id in (select id from consentimientos_firmados where paciente_id = ${id})`,
        sql`delete from consentimientos_firmados where paciente_id = ${id}`,
        sql`delete from facturas_electronicas where paciente_id = ${id}`,
        sql`update wa_mensajes set documento_id = null where documento_id in (select id from documentos where paciente_id = ${id})`,
        sql`delete from documentos where paciente_id = ${id}`,
        sql`delete from enmiendas where consulta_id in (select id from consultas where paciente_id = ${id})`,
        sql`delete from borradores_ia where paciente_id = ${id}`,
        sql`delete from consultas where paciente_id = ${id}`,
        sql`delete from presupuestos where paciente_id = ${id}`,
        sql`delete from movimientos_saldo where paciente_id = ${id}`,
        sql`update turnos set pack_vendido_id = null where paciente_id = ${id}`,
        sql`delete from packs_vendidos where paciente_id = ${id}`,
        sql`delete from pagos where paciente_id = ${id}`,
        sql`delete from pacientes where id = ${id}`,
      ];
      for (const q of pasos) await tx.execute(q);
    });
    return { error: null };
  } catch (e) {
    const x = e as { code?: string; cause?: { code?: string } };
    const codigo = x.code ?? x.cause?.code;
    if (codigo === "23503" || codigo === "P0001") return { error: "No se puede borrar: tiene ventas, facturas o tarjetas de regalo ligadas a la contabilidad. Anúlalas primero." };
    throw e;
  }
}

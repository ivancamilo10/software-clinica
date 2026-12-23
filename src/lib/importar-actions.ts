"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requerir } from "./auth";
import { hoyISO } from "./fechas";
import { auditar } from "./hc";
import { CAMPOS, POR_LOTE, revisar, type Fila } from "./importar-pacientes";
import { requerirSede } from "./sede";

const { movimientosSaldo, pacientes, pagos } = schema;
/** Marcan lo que vino del archivo: subirlo dos veces no duplica saldos ni deudas. */
const SALDO = "Saldo a favor importado";
const DEUDA = "Deuda anterior importada";

/** De esos documentos, cuáles ya son pacientes. */
export async function documentosRegistrados(documentos: string[]) {
  await requerir("configuracion");
  const docs = z.array(z.string().max(60)).max(20_000).parse(documentos);
  const hay: string[] = [];
  for (let i = 0; i < docs.length; i += 1000) hay.push(...(await db.select({ d: pacientes.documento }).from(pacientes).where(inArray(pacientes.documento, docs.slice(i, i + 1000)))).map((x) => x.d));
  return hay;
}

const FilaSchema = z.partialRecord(z.enum(CAMPOS.map((c) => c.k)), z.string().max(3000));

/** Guarda un lote. A quien ya existe sólo se le llenan los datos vacíos: nunca se pisa lo escrito aquí. */
export async function importarPacientes(lote: Fila[]): Promise<{ nuevos: number; completados: number; saldos: number; deudas: number }> {
  const u = await requerir("configuracion");
  const sede = await requerirSede();
  const hoy = hoyISO();
  const filas = z.array(FilaSchema).max(POR_LOTE).parse(lote).map((f) => revisar(f, hoy));
  if (filas.some((f) => Object.keys(f.errores).length)) throw new Error("Hay filas con errores sin corregir.");
  const r = { nuevos: 0, completados: 0, saldos: 0, deudas: 0 };
  if (!filas.length) return r;

  await db.transaction(async (tx) => {
    const previos = new Map((await tx.select().from(pacientes).where(inArray(pacientes.documento, filas.map((f) => f.datos.documento))).for("update")).map((p) => [p.documento, p]));
    for (const { datos } of filas) {
      const { saldo, deuda, ...d } = datos;
      const conserva = d.ultimaAtencion ? { fechaRetencionMinima: `${Number(d.ultimaAtencion.slice(0, 4)) + 20}${d.ultimaAtencion.slice(4).replace("-02-29", "-02-28")}` } : {};
      const previo = previos.get(d.documento);
      let id = previo?.id;
      if (previo) {
        const faltan = Object.fromEntries(Object.entries({ ...d, ...conserva }).filter(([k, v]) => v !== null && previo[k as keyof typeof previo] === null));
        if (Object.keys(faltan).length) {
          await tx.update(pacientes).set(faltan).where(eq(pacientes.id, previo.id));
          r.completados++;
        }
      } else {
        const [n] = await tx.insert(pacientes).values({ ...d, ...conserva }).onConflictDoNothing().returning({ id: pacientes.id });
        if (!n) continue; // el mismo documento dos veces en el archivo: vale la primera
        id = n.id;
        r.nuevos++;
      }
      if (saldo > 0 && !(await tx.select({ id: movimientosSaldo.id }).from(movimientosSaldo).where(and(eq(movimientosSaldo.pacienteId, id!), eq(movimientosSaldo.concepto, SALDO))).limit(1)).length) {
        await tx.insert(movimientosSaldo).values({ pacienteId: id!, monto: saldo.toFixed(2), concepto: SALDO, usuarioId: u.id });
        r.saldos++;
      }
      if (deuda > 0 && !(await tx.select({ id: pagos.id }).from(pagos).where(and(eq(pagos.pacienteId, id!), eq(pagos.concepto, DEUDA))).limit(1)).length) {
        await tx.insert(pagos).values({ pacienteId: id!, sedeId: sede.id, concepto: DEUDA, monto: deuda.toFixed(2), metodo: "efectivo", estado: "pendiente" });
        r.deudas++;
      }
    }
  });
  await auditar(u, "configuracion", { detalle: `Importó pacientes de un archivo: ${r.nuevos} nuevos, ${r.completados} completados, ${r.saldos} saldos a favor y ${r.deudas} deudas` });
  revalidatePath("/pacientes");
  revalidatePath("/deudas");
  return r;
}

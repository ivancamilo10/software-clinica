"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { modeloDelAyudante, ordenarServicios } from "./ayudante-modelo";
import { requerir } from "./auth";
import { hoyISO } from "./fechas";
import { auditar } from "./hc";
import { comprobar, leerLista, MAX_LETRAS, MAX_SERVICIOS, type FilaServicio } from "./lista-servicios";
import { ErrorServicio } from "./modos";

const { servicios, tarifas } = schema;
const clave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Arma los servicios a partir de una lista escrita. No guarda nada: lo revisa una persona. */
export async function leerServicios(entrada: string): Promise<{ filas: (FilaServicio & { existe: boolean })[]; conIA: boolean; aviso?: string; error?: string }> {
  const u = await requerir("convenios");
  const texto = z.string().trim().min(3).max(MAX_LETRAS).safeParse(entrada);
  const nada = { filas: [], conIA: false };
  if (!texto.success) return { ...nada, error: "Pega una lista con al menos un servicio. Si es muy larga, hazlo por partes." };
  let filas = leerLista(texto.data);
  let conIA = false;
  let aviso: string | undefined;
  if (modeloDelAyudante()) {
    try {
      const r = comprobar(await ordenarServicios(texto.data, u.id), texto.data);
      if (r.length) [filas, conIA] = [r, true];
    } catch (e) {
      if (!(e instanceof ErrorServicio)) throw e;
      aviso = `${e.message} Leí la lista sin ella: revisa bien los nombres.`;
    }
  }
  if (!filas.length) return { ...nada, error: "No encontré servicios. Escribe uno por renglón, con su precio." };
  const hay = new Set((await db.select({ nombre: servicios.nombre }).from(servicios)).map((s) => clave(s.nombre)));
  return { filas: filas.map((f) => ({ ...f, existe: hay.has(clave(f.nombre)) })), conIA, aviso };
}

const Filas = z
  .array(
    z.object({
      nombre: z.string().trim().min(3, "hay un nombre muy corto").max(160),
      precio: z.number("falta un precio").int().min(1000, "hay un precio menor a $ 1.000").max(100_000_000, "hay un precio demasiado alto"),
      minutos: z.number().int().min(5, "la duración mínima es de 5 minutos").max(480, "la duración máxima es de 8 horas").nullable(),
    }),
  )
  .min(1, "no hay servicios por guardar")
  .max(MAX_SERVICIOS);

export async function guardarServicios(entrada: FilaServicio[]): Promise<{ error: string | null }> {
  const u = await requerir("convenios");
  const d = Filas.safeParse(entrada);
  if (!d.success) return { error: `No se guardó: ${d.error.issues[0].message}.` };
  const repetido = d.data.find((f, i) => d.data.findIndex((g) => clave(g.nombre) === clave(f.nombre)) !== i);
  if (repetido) return { error: `«${repetido.nombre}» está dos veces. Cambia el nombre o quita uno.` };
  const error = await db.transaction(async (tx) => {
    // Dos personas guardando a la vez no repiten código.
    await tx.execute(sql`select pg_advisory_xact_lock(872301)`);
    const actuales = await tx.select({ codigo: servicios.codigo, nombre: servicios.nombre }).from(servicios);
    const ya = d.data.find((f) => actuales.some((s) => clave(s.nombre) === clave(f.nombre)));
    if (ya) return `«${ya.nombre}» ya existe. Quítalo de la lista o cámbiale el nombre.`;
    const ultimo = Math.max(0, ...actuales.map((s) => Number(/^SER-(\d+)$/.exec(s.codigo)?.[1] ?? 0)));
    const nuevos = await tx
      .insert(servicios)
      .values(d.data.map((f, i) => ({ codigo: `SER-${String(ultimo + i + 1).padStart(2, "0")}`, nombre: f.nombre, duracion: f.minutos })))
      .returning({ id: servicios.id, nombre: servicios.nombre });
    const precio = new Map(d.data.map((f) => [f.nombre, f.precio]));
    await tx.insert(tarifas).values(nuevos.map((s) => ({ servicioId: s.id, planId: null, precio: precio.get(s.nombre)!.toFixed(2), vigenteDesde: hoyISO() })));
    return null;
  });
  if (error) return { error };
  await auditar(u, "configuracion", { detalle: `Creó ${d.data.length} servicios desde una lista de precios` });
  revalidatePath("/", "layout");
  return { error: null };
}

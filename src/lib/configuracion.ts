import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";

/** Parámetros que se cambian desde la aplicación. Cada clave tiene su esquema y sus valores por defecto. */
export const ESQUEMAS = {
  recordatorios: z.object({
    horasAntes: z.array(z.number().int().min(1).max(168)).max(4).default([24]),
    anamnesisHoras: z.number().int().min(0).max(168).default(48), // 0 = no enviar cuestionario previo
    consentimientoAlAgendar: z.boolean().default(true),
    indicacionesAlAtender: z.boolean().default(true),
  }),
  asistente: z.object({
    activo: z.boolean().default(true),
    nombre: z.string().min(2).max(40).default("Gala"),
    bienvenida: z.string().min(10).max(600).default("Hola, soy {nombre}, la asistente virtual de la consulta de la Dra. Angélica Gnecco."),
  }),
  presupuesto: z.object({
    topeIaUsd: z.number().min(0).max(10_000).default(30),
    topeTotalUsd: z.number().min(0).max(50_000).default(80),
    avisoPct: z.number().int().min(10).max(100).default(80),
    trm: z.number().min(500).max(20_000).default(4_000), // COP por USD, para mostrar el costo en pesos
  }),
  calidad: z.object({
    primeraRespuestaMin: z.number().int().min(1).max(1440).default(10),
    desatencionMin: z.number().int().min(5).max(2880).default(30),
    resumenDiario: z.boolean().default(true),
    resumenSemanal: z.boolean().default(true),
  }),
  informeMensual: z.object({
    activo: z.boolean().default(false),
    correos: z.array(z.email()).max(5).default([]),
    dia: z.number().int().min(1).max(28).default(1),
  }),
  automatizaciones: z.object({
    inasistencias: z.boolean().default(false),
    paquetes: z.boolean().default(false),
    presupuestos: z.boolean().default(false),
    saldos: z.boolean().default(false),
    cumpleanos: z.boolean().default(false),
  }),
  opinion: z.object({
    activo: z.boolean().default(false),
    horas: z.number().int().min(1).max(48).default(3), // después de terminar la cita
    google: z.string().max(300).default(""), // enlace «Escribir una reseña» del perfil de Google
  }),
  pantalla: z.object({
    mensajes: z.array(z.string().max(140)).max(8).default([]),
    vitrina: z.boolean().default(false),
    llamados: z.boolean().default(true),
    voz: z.boolean().default(true),
    whatsapp: z.string().max(20).default(""),
  }),
  soporte: z.object({
    nombre: z.string().max(80).default(""),
    whatsapp: z.string().max(20).default("573006984927"),
    correo: z.string().max(120).default(""),
    horario: z.string().max(120).default(""),
  }),
  emisor: z.object({
    razonSocial: z.string().max(200).default(""),
    nit: z.string().max(20).default(""),
    dv: z.string().max(1).default(""),
    direccion: z.string().max(200).default(""),
    municipio: z.string().max(5).default("08001"),
    telefono: z.string().max(30).default(""),
    email: z.string().max(120).default(""),
    responsabilidad: z.string().max(120).default("No responsable de IVA"),
    reenvioAutomatico: z.boolean().default(true),
    sectorSalud: z.boolean().default(false), // proponer la factura de salud en las citas; lo define el contador
  }),
} as const;

export type ClaveConfig = keyof typeof ESQUEMAS;
export type Config<K extends ClaveConfig> = z.infer<(typeof ESQUEMAS)[K]>;

export async function leerConfig<K extends ClaveConfig>(clave: K): Promise<Config<K>> {
  const [f] = await db.select({ valor: schema.configuracion.valor }).from(schema.configuracion).where(eq(schema.configuracion.clave, clave));
  let crudo: unknown = {};
  try {
    crudo = f ? JSON.parse(f.valor) : {};
  } catch {
    /* valor ilegible: se usan los valores por defecto */
  }
  const r = ESQUEMAS[clave].safeParse(crudo);
  return (r.success ? r.data : ESQUEMAS[clave].parse({})) as Config<K>;
}

/** Para páginas: una sola lectura por petición. */
export const getConfig = cache(async <K extends ClaveConfig>(clave: K) => {
  await connection();
  return leerConfig(clave);
});

export async function guardarConfig<K extends ClaveConfig>(clave: K, valor: Config<K>, usuarioId: number) {
  const json = JSON.stringify(ESQUEMAS[clave].parse(valor));
  await db
    .insert(schema.configuracion)
    .values({ clave, valor: json, actualizadoPor: usuarioId })
    .onConflictDoUpdate({ target: schema.configuracion.clave, set: { valor: json, actualizadoPor: usuarioId, actualizadoEn: new Date() } });
}

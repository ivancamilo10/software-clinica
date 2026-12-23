import "server-only";
import { connection } from "next/server";
import { and, desc, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { rangoMes } from "./facturacion";
import { hoyISO } from "./fechas";
import { leerConfig } from "./configuracion";
import { costoUsd, type Consumo } from "./uso-precios";

const { usoServiciosTerceros: uso, usuarios } = schema;

type Registro = Consumo & {
  servicio: "llm" | "stt" | "whatsapp" | "factus";
  modulo: "historia" | "whatsapp" | "supervision" | "facturacion" | "consentimientos" | "recordatorios";
  operacion: string;
  modelo?: string;
  simulado: boolean;
  usuarioId?: number | null;
  pacienteId?: number | null;
  conversacionId?: number | null;
  referencia?: string | null;
};

/** Anota un consumo. Si falla la anotación no se tumba la atención, pero queda en el registro del servidor. */
export async function registrarUso(r: Registro) {
  const { plantilla, ...d } = r;
  try {
    await db.insert(uso).values({ ...d, costoUsd: costoUsd(r.servicio, { ...d, plantilla }) });
  } catch (e) {
    console.error("No se pudo registrar el consumo", r.servicio, r.operacion, e instanceof Error ? e.message : "");
  }
}

export async function gastoDelMes(servicios?: Registro["servicio"][]) {
  const { inicio } = rangoMes(hoyISO().slice(0, 7));
  const [{ total }] = await db
    .select({ total: sql<number>`coalesce(sum(${uso.costoUsd}), 0)::float` })
    .from(uso)
    .where(and(gte(uso.fecha, inicio), servicios ? sql`${uso.servicio} in (${sql.join(servicios.map((s) => sql`${s}`), sql`, `)})` : undefined));
  return total;
}

export async function getConsumo(mes: string) {
  await connection();
  const { inicio, fin } = rangoMes(mes);
  const enMes = and(gte(uso.fecha, inicio), lt(uso.fecha, fin));
  const [porServicio, porModulo, porUsuario, diario, detalle, presupuesto, gastoMes, gastoIa] = await Promise.all([
    db
      .select({
        servicio: uso.servicio,
        n: sql<number>`sum(${uso.cantidad})::int`,
        entrada: sql<number>`sum(${uso.tokensEntrada})::int`,
        salida: sql<number>`sum(${uso.tokensSalida})::int`,
        segundos: sql<number>`sum(${uso.segundos})::int`,
        costo: sql<number>`sum(${uso.costoUsd})::float`,
        simulados: sql<number>`count(*) filter (where ${uso.simulado})::int`,
      })
      .from(uso)
      .where(enMes)
      .groupBy(uso.servicio),
    db.select({ modulo: uso.modulo, operacion: uso.operacion, n: sql<number>`sum(${uso.cantidad})::int`, costo: sql<number>`sum(${uso.costoUsd})::float` }).from(uso).where(enMes).groupBy(uso.modulo, uso.operacion).orderBy(desc(sql`sum(${uso.costoUsd})`)).limit(30),
    db
      .select({ nombre: sql<string>`coalesce(${usuarios.nombre}, 'Automático')`, n: sql<number>`count(*)::int`, costo: sql<number>`sum(${uso.costoUsd})::float` })
      .from(uso)
      .leftJoin(usuarios, sql`${usuarios.id} = ${uso.usuarioId}`)
      .where(enMes)
      .groupBy(usuarios.nombre)
      .orderBy(desc(sql`count(*)`))
      .limit(15),
    db.select({ dia: sql<string>`to_char(${uso.fecha} at time zone 'America/Bogota', 'YYYY-MM-DD')`, costo: sql<number>`sum(${uso.costoUsd})::float`, n: sql<number>`count(*)::int` }).from(uso).where(enMes).groupBy(sql`1`).orderBy(sql`1`),
    db.select().from(uso).where(enMes).orderBy(desc(uso.id)).limit(40),
    leerConfig("presupuesto"),
    gastoDelMes(),
    gastoDelMes(["llm", "stt"]),
  ]);
  return { porServicio, porModulo, porUsuario, diario, detalle, presupuesto, gastoMes, gastoIa };
}

import "server-only";
import { and, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { rangoMes } from "./facturacion";
import { hoyISO } from "./fechas";
import { costoUsd, type Consumo } from "./uso-precios";

const { usoServiciosTerceros: uso } = schema;

type Registro = Consumo & {
  servicio: "llm" | "stt" | "whatsapp" | "factus" | "voz";
  modulo: "historia" | "whatsapp" | "supervision" | "facturacion" | "consentimientos" | "recordatorios" | "ayudante";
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


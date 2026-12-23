import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { filas } from "./facturacion";
import { ErrorServicio } from "./modos";
import { pausaEntreEnvios, whatsappListo } from "./puente";

const { colaEnvios } = schema;

/** Trabajos hacia terceros. Cada tipo tiene su manejador en `ejecutar`. */
export type Trabajo =
  | { tipo: "wa_texto"; conversacionId?: number; telefono: string; pacienteId?: number | null; texto: string; modulo: "whatsapp" | "consentimientos" | "facturacion" | "recordatorios" }
  | { tipo: "wa_documento"; telefono: string; pacienteId?: number | null; documentoId: number; texto: string; modulo: "whatsapp" | "consentimientos" | "facturacion" | "recordatorios" }
  | { tipo: "factus"; facturaId: number };

const MAX_INTENTOS = 6;
/** Espera entre reintentos: 1, 4, 16, 64 min… hasta 6 horas. */
export const esperaReintento = (intento: number) => Math.min(4 ** Math.max(0, intento - 1), 360) * 60_000;

/** Encola un trabajo. `clave` lo identifica: encolarlo otra vez no lo repite. */
export async function encolar(clave: string, t: Trabajo) {
  const [fila] = await db
    .insert(colaEnvios)
    .values({ tipo: t.tipo, clave: clave.slice(0, 120), payload: JSON.stringify(t) })
    .onConflictDoNothing()
    .returning({ id: colaEnvios.id });
  return fila?.id ?? null;
}

async function ejecutar(t: Trabajo) {
  // Import diferido: whatsapp y facturas también encolan trabajos.
  if (t.tipo === "factus") {
    const { emitirFactura } = await import("./fe");
    return emitirFactura(t.facturaId, null);
  }
  const { enviarAPaciente } = await import("./whatsapp");
  return enviarAPaciente({ telefono: t.telefono, pacienteId: t.pacienteId ?? null, texto: t.texto, documentoId: t.tipo === "wa_documento" ? t.documentoId : null, modulo: t.modulo });
}

/**
 * Procesa lo pendiente. Cada ejecución reserva sus filas (SKIP LOCKED) y les corre el próximo intento antes de trabajar:
 * si el servidor se cae a mitad, el trabajo vuelve a salir solo.
 */
export async function procesarCola(o: { id?: number; limite?: number } = {}) {
  const conWhatsapp = !!o.id || (await whatsappListo());
  const tomadas = filas<{ id: number; payload: string; intentos: number }>(
    await db.execute(sql`
      update cola_envios set intentos = intentos + 1, proximo_intento = now() + interval '5 minutes'
      where id in (select id from cola_envios where estado = 'pendiente' and proximo_intento <= now()
        ${conWhatsapp ? sql`` : sql`and tipo = 'factus'`}
        ${o.id ? sql`and id = ${o.id}` : sql``} order by proximo_intento limit ${o.limite ?? 25} for update skip locked)
      returning id, payload, intentos`),
  );
  let hechos = 0;
  let fallidos = 0;
  for (const [i, f] of tomadas.entries()) {
    try {
      const trabajo = JSON.parse(f.payload) as Trabajo;
      if (i > 0 && trabajo.tipo !== "factus") await pausaEntreEnvios();
      await ejecutar(trabajo);
      hechos++;
      await db.update(colaEnvios).set({ estado: "hecho", hechoEn: new Date(), error: null }).where(eq(colaEnvios.id, f.id));
    } catch (e) {
      fallidos++;
      const definitivo = f.intentos >= MAX_INTENTOS || (e instanceof ErrorServicio && !e.reintentable);
      if (!(e instanceof ErrorServicio)) console.error("Cola:", e);
      await db
        .update(colaEnvios)
        .set({ estado: definitivo ? "fallido" : "pendiente", error: e instanceof ErrorServicio ? e.message : "Error inesperado: revisa el registro del servidor.", proximoIntento: new Date(Date.now() + esperaReintento(f.intentos)) })
        .where(eq(colaEnvios.id, f.id));
    }
  }
  return { hechos, fallidos };
}

/** Encola y lo intenta enseguida. Devuelve el error (en español) si el primer intento no salió. */
export async function encolarYEnviar(clave: string, t: Trabajo): Promise<{ error: string | null; repetido: boolean }> {
  const id = await encolar(clave, t);
  if (!id) return { error: null, repetido: true };
  await procesarCola({ id });
  const [f] = await db.select({ estado: colaEnvios.estado, error: colaEnvios.error }).from(colaEnvios).where(eq(colaEnvios.id, id));
  return { error: f.estado === "hecho" ? null : (f.error ?? "Quedó en cola para reintentar."), repetido: false };
}

export async function reintentarFallidos() {
  await db.update(colaEnvios).set({ estado: "pendiente", intentos: 0, proximoIntento: new Date() }).where(eq(colaEnvios.estado, "fallido"));
  return procesarCola();
}

export async function getCola() {
  const [[resumen], lista] = await Promise.all([
    db
      .select({
        pendientes: sql<number>`count(*) filter (where ${colaEnvios.estado} = 'pendiente')::int`,
        fallidos: sql<number>`count(*) filter (where ${colaEnvios.estado} = 'fallido')::int`,
      })
      .from(colaEnvios),
    db.select().from(colaEnvios).where(sql`${colaEnvios.estado} <> 'hecho'`).orderBy(desc(colaEnvios.id)).limit(20),
  ]);
  return { ...resumen, lista };
}

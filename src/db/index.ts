import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

/**
 * Conexión a la base de datos.
 * - Con DATABASE_URL (Neon) → driver HTTP serverless de Neon (ideal para Vercel).
 * - Sin DATABASE_URL → PGlite: un Postgres embebido en ./.data/pglite para desarrollo local.
 */
function createDb() {
  const url = process.env.DATABASE_URL;
  if (url) {
    return drizzleNeon(neon(url), { schema });
  }
  // En la nube (Netlify, Vercel, funciones) no hay disco persistente: sin DATABASE_URL los datos se perderían.
  if (process.env.NETLIFY || process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
    throw new Error("Falta DATABASE_URL: configura la base Neon en las variables del sitio.");
  // Import dinámico para que PGlite nunca se cargue en producción.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite");
  const client = new PGlite(process.env.PGLITE_DIR ?? "./.data/pglite");
  return drizzle(client, { schema }) as unknown as ReturnType<typeof drizzleNeon<typeof schema>>;
}

type Db = ReturnType<typeof drizzleNeon<typeof schema>>;
const g = globalThis as unknown as { __db?: Db };

/** Se conecta recién en la primera consulta (no al importar el módulo durante el build). */
export const db = new Proxy({} as Db, {
  get(_, prop) {
    g.__db ??= createDb();
    const value = Reflect.get(g.__db, prop);
    return typeof value === "function" ? value.bind(g.__db) : value;
  },
});

export { schema };

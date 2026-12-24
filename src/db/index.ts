import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cadenaPara } from "./cadena";
import * as schema from "./schema";

/**
 * Conexión a la base de datos.
 * - Con DATABASE_URL (PostgreSQL, p. ej. Amazon RDS/Aurora) → pool de node-postgres con SSL.
 * - Sin DATABASE_URL → PGlite: un Postgres embebido en ./.data/pglite para desarrollo local.
 */
function createDb() {
  const url = process.env.DATABASE_URL;
  if (url) {
    // DATABASE_SSL=off sólo para un Postgres local/de pruebas sin TLS.
    const ssl = process.env.DATABASE_SSL === "off" ? false : { rejectUnauthorized: false };
    const pool = new Pool({ connectionString: cadenaPara(url), ssl, max: 5, idleTimeoutMillis: 20_000 });
    return drizzlePg(pool, { schema });
  }
  // En la nube no hay disco persistente: sin DATABASE_URL los datos se perderían.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.AWS_EXECUTION_ENV || process.env.AMPLIFY_APP_ID)
    throw new Error("Falta DATABASE_URL: configura la base PostgreSQL en las variables de entorno del hosting.");
  // Import dinámico para que PGlite nunca se cargue en producción.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite");
  const client = new PGlite(process.env.PGLITE_DIR ?? "./.data/pglite");
  return drizzle(client, { schema }) as unknown as ReturnType<typeof drizzlePg<typeof schema>>;
}

type Db = ReturnType<typeof drizzlePg<typeof schema>>;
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
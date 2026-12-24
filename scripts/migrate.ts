import "dotenv/config";
import { cadenaPara } from "../src/db/cadena";

/** Aplica las migraciones de ./drizzle a PostgreSQL (si hay DATABASE_URL) o a PGlite local. */
async function main() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: cadenaPara(url), ssl: process.env.DATABASE_SSL === "off" ? false : { rejectUnauthorized: false } });
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
    await pool.end();
    console.log("✔ Migraciones aplicadas en PostgreSQL");
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
    (await import("node:fs")).mkdirSync(dir, { recursive: true });
    const client = new PGlite(dir);
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    await client.close();
    console.log("✔ Migraciones aplicadas en PGlite local (./.data/pglite)");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * Prepara una base PGlite NUEVA sólo para las pruebas (./.data/e2e), con migraciones y datos de demostración.
 * Nunca toca Neon: se borra DATABASE_URL antes de correr los scripts.
 */
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const dir = process.env.PGLITE_DIR ?? "./.data/e2e";
if (!dir.includes("e2e")) throw new Error(`PGLITE_DIR de pruebas inesperado: ${dir}`);
rmSync(dir, { recursive: true, force: true });
const env = { ...process.env, PGLITE_DIR: dir, DATABASE_URL: "", SEED_PASSWORD: "", SEED_VARIOS_PROFESIONALES: "1" };
delete (env as Record<string, string | undefined>).SEED_PASSWORD;
execSync("npx tsx scripts/migrate.ts", { stdio: "inherit", env });
execSync("npx tsx scripts/seed.ts", { stdio: "inherit", env });
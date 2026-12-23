/**
 * Prepara una base PGlite NUEVA sólo para las pruebas (./.data/e2e), con migraciones y datos de demostración.
 * Nunca toca una base remota: se borra DATABASE_URL, salvo que sea el PostgreSQL local que valida playwright.config.ts.
 */
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const dir = process.env.PGLITE_DIR ?? "./.data/e2e";
if (!dir.includes("e2e")) throw new Error(`PGLITE_DIR de pruebas inesperado: ${dir}`);
rmSync(dir, { recursive: true, force: true });
const url = process.env.DATABASE_URL ?? "";
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) ? url : "";
const env = { ...process.env, PGLITE_DIR: dir, DATABASE_URL: local, SEED_PASSWORD: local ? "clinica-demo-2026" : "", SEED_VARIOS_PROFESIONALES: "1" };
if (!local) delete (env as Record<string, string | undefined>).SEED_PASSWORD;
execSync("npx tsx scripts/migrate.ts", { stdio: "inherit", env });
execSync("npx tsx scripts/seed.ts -- --demo", { stdio: "inherit", env });
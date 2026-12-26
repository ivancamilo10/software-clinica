import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas de punta a punta. Levantan la app compilada (next build + next start) en el puerto 3200
 * sobre una base PGlite nueva en ./.data/e2e con datos de demostración. Nunca usan Neon ni producción.
 *
 *   npm run test:e2e            → todas
 *   npx playwright test agenda  → sólo un archivo
 *   npx playwright show-report  → informe HTML del último run
 */
/** Para correr partes en paralelo: cada una con su puerto y su base (PGlite admite un solo proceso). */
const PUERTO = Number(process.env.PW_PUERTO ?? 3200);
const DIR = process.env.PW_DIR ?? "./.data/e2e";
/** PW_COMPILADO=1 usa el .next ya compilado. */
const compilar = process.env.PW_COMPILADO ? "" : "npx next build && ";
/** Si el Chromium instalado no es el de esta versión de Playwright (p. ej. en un contenedor): PW_CHROMIUM=/ruta/chromium. */
const launchOptions = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
/** Opcional: correr contra un PostgreSQL de verdad, vacío y LOCAL. Cualquier otro servidor se rechaza. */
const PG = process.env.PW_DATABASE_URL ?? "";
if (PG && !["localhost", "127.0.0.1"].includes(new URL(PG).hostname)) throw new Error("PW_DATABASE_URL sólo admite un PostgreSQL local de pruebas.");
const env = { PGLITE_DIR: DIR, DATABASE_URL: PG, DATABASE_SSL: PG ? "off" : "", APP_URL: `http://localhost:${PUERTO}`, WHATSAPP_APP_SECRET: "secreto-e2e", WHATSAPP_VERIFY_TOKEN: "verifica-e2e", INTEGRACIONES_MODO: "sandbox", CRON_SECRET: "cron-e2e", ALMACEN: "bd", PORTAL_WEB: "si", ELEVENLABS_API_KEY: "clave-e2e", VOZ_HORARIO: "0-24", ELEVENLABS_URL: `http://localhost:${PUERTO + 2000}`, ...(process.env.PW_QR && { WHATSAPP_MODO: "real", WHATSAPP_PUENTE_URL: `http://localhost:${PUERTO + 1000}`, WHATSAPP_PUENTE_CLAVE: "clave-e2e" }) };

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // PGlite es de un solo proceso y las pruebas comparten datos: en serie
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: `./test-results/${PUERTO}`,
  reporter: [["list"], ["html", { open: "never", outputFolder: PUERTO === 3200 ? "playwright-report" : `playwright-report/${PUERTO}` }]],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions,
  },
  projects: [
    { name: "logica", testMatch: /(logica|base|plataforma-logica)\.spec\.ts/ },
    { name: "chromium", testIgnore: /(logica|base|plataforma-logica)\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: process.argv.includes("--project=logica") ? undefined : {
    command: `npx tsx e2e/preparar-db.ts && ${compilar}npx next start -p ${PUERTO}`,
    url: `http://localhost:${PUERTO}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env,
    stdout: "ignore",
    stderr: "pipe",
  },
});

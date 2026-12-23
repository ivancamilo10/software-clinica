import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas de punta a punta. Levantan la app compilada (next build + next start) en el puerto 3200
 * sobre una base PGlite nueva en ./.data/e2e con datos de demostración. Nunca usan Neon ni producción.
 *
 *   npm run test:e2e            → todas
 *   npx playwright test agenda  → sólo un archivo
 *   npx playwright show-report  → informe HTML del último run
 */
const PUERTO = 3200;
/** Si el Chromium instalado no es el de esta versión de Playwright (p. ej. en un contenedor): PW_CHROMIUM=/ruta/chromium. */
const launchOptions = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
const env = { PGLITE_DIR: "./.data/e2e", DATABASE_URL: "", APP_URL: `http://localhost:${PUERTO}`, WHATSAPP_APP_SECRET: "secreto-e2e", WHATSAPP_VERIFY_TOKEN: "verifica-e2e", IA_MODO: "simulada" };

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // PGlite es de un solo proceso y las pruebas comparten datos: en serie
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions,
  },
  projects: [
    { name: "logica", testMatch: /logica\.spec\.ts/ },
    { name: "chromium", testIgnore: /logica\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npx tsx e2e/preparar-db.ts && npx next build && npx next start -p ${PUERTO}`,
    url: `http://localhost:${PUERTO}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env,
    stdout: "ignore",
    stderr: "pipe",
  },
});

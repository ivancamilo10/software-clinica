import { execSync } from "node:child_process";

/**
 * Construcción en Vercel. Primero compila y sólo entonces toca la base: si la compilación falla, los datos no cambian.
 * En producción aplica las migraciones y, mientras exista SEED_PASSWORD, crea el primer administrador.
 * Las vistas previas nunca modifican la base.
 */
const correr = (c: string) => execSync(c, { stdio: "inherit" });
const produccion = process.env.VERCEL_ENV === "production";

if (produccion && !process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL: agrégala en Vercel → Settings → Environment Variables (Production) y vuelve a publicar.");
  process.exit(1);
}
correr("npx next build");
if (produccion) {
  correr("npx tsx scripts/migrate.ts");
  if (process.env.SEED_PASSWORD) correr("npx tsx scripts/init-produccion.ts");
  // Una sola vez: si la doctora la borra, no vuelve a aparecer con la siguiente publicación.
  correr("npx tsx scripts/ejemplo.ts --si --una-vez");
}

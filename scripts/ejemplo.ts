/**
 * Crea la historia de ejemplo (ver src/lib/ejemplo.ts). Se puede borrar completa desde la ficha.
 *
 *   npm run db:ejemplo                          → la crea si no existe
 *   npx tsx scripts/ejemplo.ts --si --una-vez   → la crea sólo si nunca se había creado (al publicar)
 */
import "dotenv/config";
import { huboEjemplo, sembrarEjemplo } from "../src/lib/ejemplo";

async function main() {
  if (process.argv.includes("--una-vez") && (await huboEjemplo())) return console.log("La historia de ejemplo ya se había creado antes.");
  const r = await sembrarEjemplo();
  console.log("error" in r ? r.error : "✔ Historia de ejemplo creada.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

import "dotenv/config";

/** Aplica las migraciones de ./drizzle a Neon (si hay DATABASE_URL) o a PGlite local. */
async function main() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    await migrate(drizzle(neon(url)), { migrationsFolder: "./drizzle" });
    console.log("✔ Migraciones aplicadas en Neon");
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

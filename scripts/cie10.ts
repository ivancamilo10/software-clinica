import "dotenv/config";
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { db, schema } from "../src/db";
import { normalizar } from "../src/lib/asistente-nlu";

/**
 * Carga el catálogo CIE-10 completo desde un CSV del Ministerio de Salud: `npm run cie10:importar archivo.csv`.
 * Toma las dos primeras columnas (código y nombre), separadas por «;», «,» o tabulador. Se puede repetir: actualiza los nombres.
 */
const celdas = (linea: string, sep: string) => {
  const r: string[] = [];
  for (const m of linea.matchAll(new RegExp(`(?:^|${sep})(?:"((?:[^"]|"")*)"|([^${sep}]*))`, "g"))) r.push((m[1]?.replace(/""/g, '"') ?? m[2] ?? "").trim());
  return r;
};

async function main() {
  const ruta = process.argv[2];
  if (!ruta) throw new Error("Indica el archivo: npm run cie10:importar ruta/al/archivo.csv");
  const lineas = readFileSync(ruta, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const sep = [";", "\t", ","].find((s) => lineas[0]?.includes(s)) ?? ";";
  const filas = new Map<string, string>();
  let omitidas = 0;
  for (const l of lineas) {
    const [c = "", nombre = ""] = celdas(l, sep);
    const plano = c.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z]\d{2}[0-9A-Z]?$/.test(plano) || !nombre) omitidas++;
    else filas.set(plano.length > 3 ? `${plano.slice(0, 3)}.${plano.slice(3)}` : plano, nombre.slice(0, 300));
  }
  const datos = [...filas].map(([codigo, nombre]) => ({ codigo, nombre, busqueda: normalizar(`${codigo} ${nombre}`).slice(0, 320) }));
  if (!datos.length) throw new Error("El archivo no tiene códigos CIE-10 en la primera columna.");
  for (let i = 0; i < datos.length; i += 500)
    await db.insert(schema.cie10).values(datos.slice(i, i + 500)).onConflictDoUpdate({ target: schema.cie10.codigo, set: { nombre: sql`excluded.nombre`, busqueda: sql`excluded.busqueda`, activo: true } });
  console.log(`✔ CIE-10: ${datos.length} códigos cargados; ${omitidas} líneas omitidas (encabezados o códigos no válidos).`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });

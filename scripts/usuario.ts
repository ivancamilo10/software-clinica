import { config } from "dotenv";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/**
 * Crea un usuario, o le pone una contraseña nueva si ya existe, en la base de PRODUCCIÓN (Neon).
 * La contraseña la escribes tú en la consola (no se ve al escribirla) y nunca queda en ningún archivo.
 *
 *   npm run usuario
 *
 * Toma DATABASE_URL de .env.produccion.local. Sin ese archivo usa la base local (PGlite).
 * Los usuarios médicos se crean desde la aplicación (Usuarios), porque van ligados a su ficha de profesional.
 */
if (existsSync(".env.produccion.local")) config({ path: ".env.produccion.local", quiet: true });

const ROLES = ["admin", "recepcion", "contador"] as const;
const MIN = 12;

let silencio = false;
const salida = new Writable({
  write(chunk, _enc, cb) {
    if (!silencio) process.stdout.write(chunk);
    cb();
  },
});
const rl = createInterface({ input: process.stdin, output: salida, terminal: true });
const preguntar = (q: string) => new Promise<string>((ok) => rl.question(q, (r) => ok(r.trim())));
async function preguntarOculto(q: string) {
  process.stdout.write(q);
  silencio = true;
  const r = await new Promise<string>((ok) => rl.question("", ok));
  silencio = false;
  process.stdout.write("\n");
  return r;
}

async function main() {
  const { eq } = await import("drizzle-orm");
  const { db, schema } = await import("../src/db");
  const { hashPassword } = await import("../src/lib/password");
  const { usuarios, usuarioSedes, sedes, sesiones } = schema;

  console.log(process.env.DATABASE_URL ? "Base: PRODUCCIÓN (Neon)\n" : "Base: local (PGlite)\n");

  const usuario = (await preguntar("Usuario para ingresar (ej. juan.perez): ")).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) throw new Error("Usuario inválido: 3 a 40 letras, números, punto o guion, sin espacios.");
  const [existe] = await db.select({ id: usuarios.id, nombre: usuarios.nombre, rol: usuarios.rol }).from(usuarios).where(eq(usuarios.usuario, usuario));

  let nombre = existe?.nombre ?? "";
  let rol: (typeof ROLES)[number] = "admin";
  if (existe) {
    console.log(`"${usuario}" ya existe (${existe.nombre}, ${existe.rol}): se le pondrá una contraseña nueva y se cerrarán sus sesiones abiertas.`);
    if ((await preguntar("¿Continuar? (s/n): ")).toLowerCase() !== "s") return console.log("Cancelado.");
  } else {
    nombre = await preguntar("Nombre completo: ");
    if (nombre.length < 2) throw new Error("Escribe el nombre.");
    const r = (await preguntar(`Rol (${ROLES.join(" / ")}): `)).toLowerCase();
    if (!(ROLES as readonly string[]).includes(r)) throw new Error(`Rol inválido. Usa uno de: ${ROLES.join(", ")}. Los médicos se crean desde la aplicación.`);
    rol = r as (typeof ROLES)[number];
  }

  const clave = await preguntarOculto(`Contraseña (mínimo ${MIN} caracteres, no se ve al escribir): `);
  if (clave.length < MIN) throw new Error(`La contraseña debe tener al menos ${MIN} caracteres.`);
  if ((await preguntarOculto("Repítela: ")) !== clave) throw new Error("Las contraseñas no coinciden.");
  const passwordHash = await hashPassword(clave);

  if (existe) {
    await db.update(usuarios).set({ passwordHash, activo: true }).where(eq(usuarios.id, existe.id));
    await db.delete(sesiones).where(eq(sesiones.usuarioId, existe.id));
    console.log(`\n✔ Contraseña de "${usuario}" actualizada.`);
  } else {
    const [nuevo] = await db.insert(usuarios).values({ nombre, usuario, rol, passwordHash }).returning({ id: usuarios.id });
    // Recepción y contabilidad trabajan por sede: se les asignan todas; ajústalo luego en Usuarios.
    if (rol !== "admin") {
      const todas = await db.select({ id: sedes.id }).from(sedes);
      if (todas.length) await db.insert(usuarioSedes).values(todas.map((s) => ({ usuarioId: nuevo.id, sedeId: s.id })));
    }
    console.log(`\n✔ Usuario "${usuario}" (${rol}) creado.`);
  }
}

main()
  .then(() => {
    rl.close();
    process.exit(0);
  })
  .catch((e) => {
    rl.close();
    console.error(`\n✖ ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  });

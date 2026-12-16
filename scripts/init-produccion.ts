import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { hashPassword } from "../src/lib/password";
import { festivosColombia } from "../src/lib/festivos";
import { hoyISO } from "../src/lib/fechas";

/**
 * Arranque de una base REAL (Neon), después de `npm run db:migrate`.
 * Crea sólo lo indispensable, sin datos de demostración:
 *  - el usuario administrador (ADMIN_USUARIO, con la contraseña inicial SEED_PASSWORD),
 *  - los festivos de Colombia del año actual y el siguiente.
 * Organización, sedes, profesionales, convenios y demás usuarios se cargan desde la aplicación.
 * Se puede volver a correr: lo que ya existe no se toca.
 */
const { usuarios, bloqueos } = schema;

async function main() {
  const usuario = (process.env.ADMIN_USUARIO ?? "admin").trim().toLowerCase();
  const clave = process.env.SEED_PASSWORD ?? "";
  if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) throw new Error("ADMIN_USUARIO inválido (3-40 letras, números, punto, guion).");

  const [existe] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.usuario, usuario));
  if (existe) console.log(`Usuario ${usuario} ya existe; se omite.`);
  else {
    if (clave.length < 12) throw new Error("Define SEED_PASSWORD con al menos 12 caracteres (cámbiala en 'Editar perfil' tras el primer ingreso).");
    await db.insert(usuarios).values({ nombre: "Administración", usuario, rol: "admin", passwordHash: await hashPassword(clave) });
    console.log(`✔ Administrador "${usuario}" creado. Cambia la contraseña al primer ingreso.`);
  }

  const anio = Number(hoyISO().slice(0, 4));
  const hay = new Set((await db.select({ desde: bloqueos.desde }).from(bloqueos).where(eq(bloqueos.tipo, "feriado"))).map((b) => b.desde));
  const nuevos = [...festivosColombia(anio), ...festivosColombia(anio + 1)].filter((f) => !hay.has(f.fecha));
  if (nuevos.length) await db.insert(bloqueos).values(nuevos.map((f) => ({ tipo: "feriado" as const, desde: f.fecha, hasta: f.fecha, motivo: `Festivo: ${f.nombre}` })));
  console.log(`✔ Festivos: ${nuevos.length} agregados.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });

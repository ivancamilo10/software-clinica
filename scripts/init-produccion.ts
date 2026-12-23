import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { hashPassword } from "../src/lib/password";
import { festivosColombia } from "../src/lib/festivos";
import { hoyISO } from "../src/lib/fechas";

/**
 * Arranque de una base REAL (Neon), después de `npm run db:migrate`.
 * Crea sólo lo indispensable, sin datos de demostración:
 *  - la cuenta de la Dra., que administra y atiende (ligada a su ficha) (ADMIN_USUARIO, con la contraseña inicial SEED_PASSWORD),
 *  - los festivos de Colombia del año actual y el siguiente.
 *  - la consulta de la Dra. (datos, sede Riomar y horario).
 * Convenios, servicios y demás usuarios se cargan desde la aplicación.
 * Se puede volver a correr: lo que ya existe no se toca.
 */
const { usuarios, bloqueos } = schema;

/** Datos de la consulta, confirmables y editables después desde Organización, Profesionales y Disponibilidad. */
const CONSULTA = { direccion: "Cra. 53 #91-150, Riomar, Barranquilla", telefono: "300 824 8665", desde: "09:00", hasta: "18:30", dias: [1, 2, 3, 4, 5] };

/** Sólo en una base sin profesionales: la Dra., su sede y su horario real. */
async function cargarConsulta() {
  const { organizacion, sedes, especialidades, profesionales, profesionalSedes, horarios } = schema;
  if ((await db.select({ id: profesionales.id }).from(profesionales).limit(1)).length) return console.log("Ya hay profesionales; no se cargan datos de la consulta.");
  const { direccion, telefono } = CONSULTA;
  await db.update(organizacion).set({ nombre: "Dra. Angélica Gnecco", direccion, telefono });
  const [sede] = await db.select({ id: sedes.id }).from(sedes).orderBy(sedes.id).limit(1);
  await db.update(sedes).set({ nombre: "Riomar", direccion, telefono }).where(eq(sedes.id, sede.id));
  await db.insert(especialidades).values({ nombre: "Dermatología" }).onConflictDoNothing();
  const [esp] = await db.select({ id: especialidades.id }).from(especialidades).where(eq(especialidades.nombre, "Dermatología"));
  const [dra] = await db.insert(profesionales).values({ nombre: "Dra. Angélica Gnecco", especialidadId: esp.id }).returning({ id: profesionales.id });
  await db.insert(profesionalSedes).values({ profesionalId: dra.id, sedeId: sede.id });
  await db.insert(horarios).values(CONSULTA.dias.map((diaSemana) => ({ profesionalId: dra.id, sedeId: sede.id, diaSemana, horaInicio: CONSULTA.desde, horaFin: CONSULTA.hasta })));
  await db.insert(schema.salas).values({ sedeId: sede.id, nombre: "Consultorio 1" }).onConflictDoNothing();
  console.log("✔ Consulta cargada: Dra. Angélica Gnecco, sede Riomar, lunes a viernes 09:00–18:30.");
}

async function main() {
  const usuario = (process.env.ADMIN_USUARIO ?? "admin").trim().toLowerCase();
  const clave = process.env.SEED_PASSWORD ?? "";
  if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) throw new Error("ADMIN_USUARIO inválido (3-40 letras, números, punto, guion).");

  await cargarConsulta(); // primero la ficha: la cuenta se liga a ella
  const [existe] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.usuario, usuario));
  if (existe) console.log(`Usuario ${usuario} ya existe; se omite.`);
  else {
    if (clave.length < 12) throw new Error("Define SEED_PASSWORD con al menos 12 caracteres (cámbiala en 'Editar perfil' tras el primer ingreso).");
    // La Dra. es la administradora: una sola cuenta con los dos perfiles. Con varios profesionales no se adivina cuál es.
    const pros = await db.select({ id: schema.profesionales.id, nombre: schema.profesionales.nombre }).from(schema.profesionales).limit(2);
    const dra = pros.length === 1 ? pros[0] : null;
    await db.insert(usuarios).values({ nombre: dra?.nombre ?? "Administración", usuario, rol: "admin", profesionalId: dra?.id ?? null, passwordHash: await hashPassword(clave) });
    console.log(`✔ Administrador "${usuario}" creado${dra ? ` para ${dra.nombre}` : ""}. Cambia la contraseña al primer ingreso.`);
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

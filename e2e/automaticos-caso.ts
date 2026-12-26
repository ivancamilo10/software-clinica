/** Lo ejecuta automatizaciones-logica.spec.ts en un proceso aparte, con una base en memoria y WhatsApp simulado. */
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { db } from "../src/db";
import { enviarAutomaticos } from "../src/lib/automatizaciones";
import { guardarConfig } from "../src/lib/configuracion";
import { hoyISO, sumarDias } from "../src/lib/fechas";

const hoy = hoyISO();
const nace = `1990-${hoy.slice(5) === "02-29" ? "02-28" : hoy.slice(5)}`;
const q = (t: string) => db.execute(sql.raw(t));
const LUNES = new Date("2026-12-28T15:00:00Z"); // 10 a. m.
const enviados = async () => ((await q("select payload from cola_envios order by id")) as unknown as { rows: { payload: string }[] }).rows.map((r) => (JSON.parse(r.payload) as { texto: string }).texto);

async function main() {
  await migrate(db as never, { migrationsFolder: "./drizzle" });
  const p = (n: string, i: number, mas = "") => `('${n}', 'Prueba', 'A${i}', '300111220${i}', ${mas || "'whatsapp', null, false"})`;
  await q(`insert into especialidades (nombre) values ('Dermatología') on conflict do nothing`);
  await q(`insert into profesionales (nombre, especialidad_id, registro) select 'Dra. Prueba', id, 'RM-1' from especialidades limit 1`);
  await q(`insert into pacientes (nombres, apellidos, documento, telefono, canal_recordatorio, fecha_nacimiento, es_prueba) values
    ${p("Falto", 1)}, ${p("Conotra", 2)}, ${p("Paquete", 3)}, ${p("Presupuesto", 4)}, ${p("Debe", 5)}, ${p("Abono", 6)},
    ${p("Cumple", 7, `'whatsapp', '${nace}', false`)}, ${p("Sinpermiso", 8, `null, '${nace}', false`)}, ${p("Silencio", 9, `'whatsapp', '${nace}', false`)}`);
  const id = (n: string) => `(select id from pacientes where nombres = '${n}')`;
  const sede = "(select id from sedes order by id limit 1)";
  const ayer = `${sumarDias(hoy, -2)}T15:00:00Z`;
  const cita = (n: string, inicio: string, estado: string) => `insert into turnos (paciente_id, profesional_id, sede_id, inicio, duracion, estado) values (${id(n)}, 1, ${sede}, '${inicio}', 30, '${estado}')`;
  await q(cita("Falto", ayer, "ausente"));
  await q(cita("Conotra", ayer.replace("15:", "17:"), "ausente"));
  await q(cita("Conotra", `${sumarDias(hoy, 5)}T17:00:00Z`, "confirmado")); // ya tiene otra: no se le escribe
  await q(`insert into servicios (codigo, nombre) values ('X1', 'Láser secreto')`);
  await q(`insert into packs (nombre, servicio_id, sesiones, precio, vigencia_dias) select 'Paquete', id, 5, 100, 90 from servicios where codigo = 'X1'`);
  await q(`insert into packs_vendidos (paciente_id, pack_id, sesiones, precio, vence_en) select ${id("Paquete")}, id, 5, 100, '${sumarDias(hoy, 10)}' from packs limit 1`);
  const pres = (n: string, estado: string, dias: number) => `insert into presupuestos (paciente_id, titulo, estado, creado_en, aceptado_en) values (${id(n)}, 'Láser secreto', '${estado}', now() - interval '${dias} days', ${estado === "aceptado" ? `now() - interval '${dias} days'` : "null"})`;
  await q(pres("Presupuesto", "enviado", 6));
  await q(pres("Falto", "enviado", 6)); // ya recibe uno: esta semana no recibe otro
  await q(pres("Debe", "aceptado", 40));
  await q(pres("Abono", "aceptado", 40)); // sin saldo
  await q(`insert into presupuesto_items (presupuesto_id, descripcion, cantidad, precio_unitario) select id, 'Láser secreto', 1, 500000 from presupuestos where paciente_id = ${id("Debe")}`);
  await q(`insert into contactos_recuperacion (paciente_id, tipo) values (${id("Silencio")}, 'no_escribir')`);

  const todo = { inasistencias: true, paquetes: true, presupuestos: true, saldos: true, cumpleanos: true };
  const apagado = await enviarAutomaticos(20, LUNES);
  await guardarConfig("automatizaciones", todo, null as never);
  const domingo = await enviarAutomaticos(20, new Date("2026-12-27T15:00:00Z"));
  const [a, b] = await Promise.all([enviarAutomaticos(20, LUNES), enviarAutomaticos(20, LUNES)]);
  const otra = await enviarAutomaticos(20, LUNES);
  console.log(`RESULTADO${JSON.stringify({ apagado, domingo, juntas: a + b, otra, textos: await enviados() })}`);
  process.exit(0);
}
void main().catch((e) => {
  console.error(e);
  process.exit(1);
});

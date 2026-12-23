import { expect, test } from "@playwright/test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

/**
 * Garantías que da la BASE DE DATOS aunque el código falle: inmutabilidad, notas firmadas, auditoría, cruces de agenda,
 * retención y revisión de la IA. Corre sobre un Postgres en memoria con las migraciones reales.
 */
let pg: PGlite;
const q = async <T = Record<string, unknown>>(s: string, p: unknown[] = []) => (await pg.query<T>(s, p)).rows;

test.describe.configure({ mode: "serial" });
test.beforeAll(async () => {
  pg = new PGlite();
  await migrate(drizzle(pg), { migrationsFolder: "./drizzle" });
  await pg.exec(`
    insert into especialidades (nombre) values ('Dermatología') on conflict do nothing;
    insert into profesionales (nombre, especialidad_id, registro, firma) select 'Dra. Prueba', id, 'RM-1', 'data:image/png;base64,AAAA' from especialidades limit 1;
    insert into profesionales (nombre, especialidad_id, registro) select 'Dr. Dos', id, 'RM-2' from especialidades limit 1;
    insert into usuarios (nombre, usuario, password_hash, rol, profesional_id) values ('Dra. Prueba', 'dra', 'x', 'medico', 1);
    insert into pacientes (nombres, apellidos, documento) values ('Ana', 'Uno', '1001'), ('Luis', 'Dos', '1002');
    insert into salas (sede_id, nombre) select id, 'Cabina' from sedes order by id limit 1;
    insert into consultas (paciente_id, profesional_id, autor_usuario_id, motivo, diagnostico, fecha) values (1, 1, 1, 'Manchas', 'Melasma', '2026-03-10T15:00:00Z');`);
});
test.afterAll(() => pg.close());

test("una consulta firmada no se edita, no se borra ni se vacía", async () => {
  await expect(q("update consultas set diagnostico = 'Otro' where id = 1")).rejects.toThrow(/firmada/);
  await expect(q("update consultas set evolucion = 'agregado' where id = 1")).rejects.toThrow(/firmada/);
  await expect(q("update consultas set autor_nombre = 'Otro médico' where id = 1")).rejects.toThrow(/firmada/);
  await expect(q("delete from consultas where id = 1")).rejects.toThrow(/sólo agregar/);
  await expect(q("truncate consultas cascade")).rejects.toThrow(/sólo agregar/);
  await expect(q("delete from pacientes where id = 1")).rejects.toThrow(); // tampoco en cascada
});

test("la firma copia nombre, registro y firma del profesional, y la huella los cubre", async () => {
  const [c] = await q("select autor_nombre, autor_registro, autor_firma, firmada_en, huella, huella = huella_consulta(c) as integra from consultas c where id = 1");
  expect(c).toMatchObject({ autor_nombre: "Dra. Prueba", autor_registro: "RM-1", integra: true });
  expect(c.firmada_en).toBeTruthy();
  expect(String(c.huella)).toHaveLength(64);
  // Cambiar luego la ficha no altera lo ya firmado.
  await q("update profesionales set nombre = 'Dra. Cambiada' where id = 1");
  expect((await q("select autor_nombre from consultas where id = 1"))[0].autor_nombre).toBe("Dra. Prueba");
});

test("la corrección es una nota aclaratoria firmada, también inmodificable", async () => {
  await q("insert into enmiendas (consulta_id, profesional_id, motivo, texto) values (1, 1, 'Dosis', 'Es cada 12 horas')");
  const [e] = await q("select autor_registro, huella = huella_enmienda(e) as integra from enmiendas e");
  expect(e).toEqual({ autor_registro: "RM-1", integra: true });
  await expect(q("update enmiendas set texto = 'otro'")).rejects.toThrow(/sólo agregar/);
  await expect(q("delete from enmiendas")).rejects.toThrow(/sólo agregar/);
});

test("la bitácora y los documentos no admiten cambios", async () => {
  await q("insert into auditoria (usuario, accion) values ('x', 'descargar_hc')");
  await q("insert into documentos (tipo, nombre, mime, contenido, bytes, huella) values ('consentimiento', 'a.pdf', 'application/pdf', 'AA==', 1, 'h')");
  for (const t of ["auditoria", "documentos"]) {
    await expect(q(`delete from ${t}`)).rejects.toThrow(/sólo agregar/);
    await expect(q(`truncate ${t} cascade`)).rejects.toThrow(/sólo agregar/);
  }
  await expect(q("update documentos set contenido = 'BB=='")).rejects.toThrow(/sólo agregar/);
});

test("conserva la historia 20 años desde la última atención", async () => {
  const leer = async () => (await q("select ultima_atencion::text as u, fecha_retencion_minima::text as r from pacientes where id = 1"))[0];
  expect(await leer()).toEqual({ u: "2026-03-10", r: "2046-03-10" });
  await q("insert into consultas (paciente_id, profesional_id, motivo, fecha) values (1, 1, 'Control', '2026-09-01T15:00:00Z')");
  expect(await leer()).toEqual({ u: "2026-09-01", r: "2046-09-01" });
  await q("insert into consultas (paciente_id, profesional_id, motivo, fecha) values (1, 1, 'Anterior', '2025-01-01T15:00:00Z')"); // una antigua no la acorta
  expect((await leer()).r).toBe("2046-09-01");
});

test("la IA no firma sola: con un borrador sin revisar, la base rechaza la consulta", async () => {
  await q("insert into borradores_ia (tipo, paciente_id, usuario_id, contenido, modelo) values ('dictado', 1, 1, '{}', 'prueba')");
  const firmar = () => q("insert into consultas (paciente_id, profesional_id, autor_usuario_id, motivo) values (1, 1, 1, 'Con IA')");
  await expect(firmar()).rejects.toThrow(/IA_SIN_REVISAR/);
  await expect(q(`update borradores_ia set contenido = '{"a":1}'`)).rejects.toThrow(/no se modifica/);
  await q("update borradores_ia set estado = 'revisado'");
  await firmar();
});

test("la agenda no permite cruces de profesional ni de sala", async () => {
  const cita = (pro: number, hora: string, o: { sala?: number; sobre?: boolean; dur?: number } = {}) =>
    q("insert into turnos (paciente_id, profesional_id, sede_id, inicio, duracion, sala_id, sobreturno) values (2, $1, (select min(id) from sedes), $2, $3, $4, $5) returning id", [pro, `2027-02-01T${hora}:00-05:00`, o.dur ?? 30, o.sala ?? null, o.sobre ?? false]);
  const [a] = await cita(1, "09:00", { sala: 1 });
  await expect(cita(1, "09:15")).rejects.toThrow(/CRUCE_PROFESIONAL/);
  await expect(cita(1, "08:45")).rejects.toThrow(/CRUCE_PROFESIONAL/);
  await expect(cita(2, "09:15", { sala: 1 })).rejects.toThrow(/CRUCE_SALA/);
  await expect(cita(2, "09:15", { sala: 1, sobre: true })).rejects.toThrow(/CRUCE_SALA/); // un sobreturno no multiplica salas
  await cita(1, "09:30", { sala: 1 }); // pegadas sí
  const [s] = await cita(1, "09:10", { sobre: true });
  await q("update turnos set estado = 'confirmado' where id = $1", [s.id]);
  await q("update turnos set estado = 'cancelado' where id = $1", [a.id]);
  await cita(2, "09:00", { sala: 1 }); // al cancelar se libera la sala
  await expect(q("update turnos set estado = 'confirmado' where id = $1", [a.id])).rejects.toThrow(/CRUCE_SALA/); // y no se puede revivir encima
});

test("una factura aceptada no cambia y una cita no se factura dos veces", async () => {
  const nueva = (ref: string, turno: number | null) => q("insert into facturas_electronicas (referencia, sede_id, turno_id, cliente_tipo_doc, cliente_documento, cliente_nombre, total) values ($1, (select min(id) from sedes), $2, 'CC', '1', 'Ana', 100) returning id", [ref, turno]);
  const [t] = await q("select min(id) as id from turnos");
  const [f] = await nueva("R1", t.id as number);
  await expect(nueva("R2", t.id as number)).rejects.toThrow(/fe_turno_unico/);
  await q("update facturas_electronicas set estado = 'aceptada', numero = 'SETP1' where id = $1", [f.id]);
  await expect(q("update facturas_electronicas set total = 1 where id = $1", [f.id])).rejects.toThrow(/nota crédito/);
  await expect(q("delete from facturas_electronicas where id = $1", [f.id])).rejects.toThrow(/no se borra/);
});

test("ninguna tabla queda abierta en la API de Supabase", async () => {
  const abiertas = await q("select tablename from pg_tables where schemaname = 'public' and not rowsecurity");
  expect(abiertas).toEqual([]);
});

test("sólo una historia nacida como de prueba se edita y se borra; una real no puede volverse de prueba", async () => {
  await expect(q("update pacientes set es_prueba = true where id = 1")).rejects.toThrow(/sólo agregar/);
  const [p] = await q<{ id: number }>("insert into pacientes (nombres, apellidos, documento, es_prueba) values ('Eva', 'Práctica', '9001', true) returning id");
  const [c] = await q<{ id: number }>("insert into consultas (paciente_id, profesional_id, motivo) values ($1, 1, 'Práctica') returning id", [p.id]);
  await q("insert into enmiendas (consulta_id, profesional_id, motivo, texto) values ($1, 1, 'Dosis', 'Nota de práctica')", [c.id]);
  await q("insert into movimientos_saldo (paciente_id, monto, concepto) values ($1, 10, 'x')", [p.id]);

  await q("update consultas set diagnostico = 'Corregido' where id = $1", [c.id]);
  expect((await q("select huella = huella_consulta(c) as integra from consultas c where id = $1", [c.id]))[0].integra).toBe(true);
  // No sirve para llevarse una consulta de una historia a otra
  await expect(q("update consultas set paciente_id = 1 where id = $1", [c.id])).rejects.toThrow(/firmada/);
  await expect(q("update consultas set paciente_id = $1 where id = 1", [p.id])).rejects.toThrow(/firmada/);
  await expect(q("update pacientes set es_prueba = false where id = $1", [p.id])).rejects.toThrow(/sólo agregar/);

  for (const t of ["enmiendas where consulta_id = " + c.id, "consultas where id = " + c.id, "movimientos_saldo where paciente_id = " + p.id, "pacientes where id = " + p.id]) await q(`delete from ${t}`);
  await expect(q("delete from consultas where id = 1")).rejects.toThrow(/sólo agregar/);
});

import "dotenv/config";
import { sembrarEjemplo } from "../src/lib/ejemplo";
import { and, asc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { db, schema } from "../src/db";
import { TZ_OFFSET, hoyISO, rangoDia } from "../src/lib/fechas";
import { DENOMINACIONES, type Conteo } from "../src/lib/arqueo";
import { hashPassword } from "../src/lib/password";
import { festivosColombia } from "../src/lib/festivos";
import { repartir } from "../src/lib/copago";
import { detectarAlertas, hayMolestia, puntuarPorReglas, tiemposRespuesta, type MensajeEval } from "../src/lib/calidad-reglas";

const { profesionales, pacientes, turnos, consultas, pagos, usuarios, sedes, especialidades, organizacion, profesionalSedes, usuarioSedes, horarios, bloqueos, aseguradoras, planes, servicios, tarifas, cajas, egresos } =
  schema;

const nombres = ["Laura", "Andrés", "Camila", "Juan", "Valentina", "Santiago", "Mariana", "Felipe", "Daniela", "Sebastián", "Paula", "Mateo", "Natalia", "Carlos", "Sofía", "Diego", "Isabella", "Julián", "Gabriela", "Tomás", "Lucía", "Martín", "Ana", "Nicolás"];
const apellidos = ["García", "Rodríguez", "Martínez", "López", "Gómez", "Hernández", "Díaz", "Moreno", "Rojas", "Vargas", "Castro", "Ortiz", "Ramírez", "Torres", "Suárez", "Jiménez", "Ruiz", "Mendoza"];
const grupos = ["O+", "O-", "A+", "A-", "B+", "AB+"];
const motivos = ["Control general", "Dolor de cabeza", "Control de presión arterial", "Dolor abdominal", "Tos persistente", "Revisión de exámenes", "Dolor lumbar", "Chequeo anual", "Control de diabetes", "Palpitaciones"];
const diagnosticos: [string, string][] = [
  ["I10", "Hipertensión esencial (primaria)"],
  ["R51", "Cefalea"],
  ["J06.9", "Infección aguda de vías respiratorias superiores"],
  ["E11.9", "Diabetes mellitus tipo 2 sin complicaciones"],
  ["M54.5", "Lumbago no especificado"],
  ["Z00.0", "Examen médico general"],
  ["K29.7", "Gastritis no especificada"],
];

const VARIOS = process.env.SEED_VARIOS_PROFESIONALES === "1";
if (!VARIOS) {
  // La demostración es de una consulta de dermatología: motivos y diagnósticos de esa especialidad.
  motivos.splice(0, motivos.length, "Manchas en la cara", "Acné", "Control de melasma", "Revisión de lunares", "Caída del cabello", "Láser de manchas", "Toxina botulínica", "Rosácea", "Dermatitis en manos", "Control de psoriasis");
  diagnosticos.splice(0, diagnosticos.length, ["L81.1", "Cloasma (melasma)"], ["L70.0", "Acné vulgar"], ["L71.9", "Rosácea, no especificada"], ["D22.9", "Nevo melanocítico, sitio no especificado"], ["L64.9", "Alopecia androgénica, no especificada"], ["L57.0", "Queratosis actínica"], ["L20.9", "Dermatitis atópica, no especificada"]);
}

const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: T[]) => a[rnd(a.length)];

function fechaEn(diasDesdeHoy: number, hora: number, minuto: number) {
  const base = new Date(`${hoyISO()}T00:00:00${TZ_OFFSET}`);
  base.setUTCDate(base.getUTCDate() + diasDesdeHoy);
  const ymd = base.toISOString().slice(0, 10);
  const hh = String(hora).padStart(2, "0");
  const mm = String(minuto).padStart(2, "0");
  return new Date(`${ymd}T${hh}:${mm}:00${TZ_OFFSET}`);
}

/**
 * Usuarios de prueba. En local (PGlite) usan CLAVE_DEMO.
 * En Neon/producción es obligatorio definir SEED_PASSWORD (y cambiarla después del primer ingreso).
 */
const CLAVE_DEMO = "clinica-demo-2026";

/** Crea los usuarios de prueba que falten (por nombre de usuario) y les asigna sedes. */
async function sembrarUsuarios() {
  const pros = await db.select().from(profesionales);
  const todasSedes = (await db.select({ id: sedes.id }).from(sedes).orderBy(asc(sedes.id))).map((s) => s.id);
  const proSedes = await db.select().from(profesionalSedes);

  const deseados = [
    { nombre: "Administración", usuario: "admin", rol: "admin" as const, sedes: [] as number[] },
    { nombre: "Recepción", usuario: "recepcion", rol: "recepcion" as const, sedes: todasSedes.slice(0, 1) },
    { nombre: "Contabilidad", usuario: "contador", rol: "contador" as const, sedes: todasSedes },
    { nombre: "Auditoría externa", usuario: "auditor", rol: "auditor" as const, sedes: [] as number[] },
    { nombre: "Karen Pérez", usuario: "asesora", rol: "recepcion" as const, sedes: todasSedes },
    ...pros
      .filter((p) => p.email)
      .map((p) => ({
        nombre: p.nombre,
        usuario: p.email!.split("@")[0].toLowerCase(), // ej. rsalem
        email: p.email!.toLowerCase(),
        rol: p.email === "agnecco@clinica.co" ? ("admin" as const) : ("medico" as const), // la Dra. administra y atiende
        profesionalId: p.id,
        sedes: proSedes.filter((ps) => ps.profesionalId === p.id).map((ps) => ps.sedeId),
      })),
  ];
  const existentes = new Set((await db.select({ usuario: usuarios.usuario }).from(usuarios)).map((u) => u.usuario));
  const faltan = deseados.filter((d) => !existentes.has(d.usuario));
  if (!faltan.length) return console.log("Usuarios ya creados; se omiten.");

  const clave = process.env.SEED_PASSWORD ?? (process.env.DATABASE_URL ? null : CLAVE_DEMO);
  if (!clave) throw new Error("Define SEED_PASSWORD (mín. 10 caracteres) para crear los usuarios iniciales en Neon.");
  if (clave.length < 10) throw new Error("SEED_PASSWORD debe tener al menos 10 caracteres.");
  const passwordHash = await hashPassword(clave);

  for (const { sedes: sedeIds, ...u } of faltan) {
    const [nuevo] = await db.insert(usuarios).values({ ...u, passwordHash }).returning({ id: usuarios.id });
    if (sedeIds.length) await db.insert(usuarioSedes).values(sedeIds.map((sedeId) => ({ usuarioId: nuevo.id, sedeId })));
  }
  console.log(`✔ Usuarios creados: ${faltan.map((u) => u.usuario).join(", ")} (contraseña de demostración en scripts/seed.ts).`);
}

/** Organización y sedes. La migración ya creó "Sede principal"; aquí se le da nombre real y se agrega otra. */
async function sembrarSedes() {
  await db.update(organizacion).set({ nombre: "Dra. Angélica Gnecco", nit: "900.123.456-7", telefono: "+57 605 555 0100", direccion: "Cra. 53 # 91-150, Barranquilla" });
  await db.update(sedes).set({ nombre: "Sede Centro", direccion: "Cra. 53 # 91-150, Barranquilla" }).where(eq(sedes.nombre, "Sede principal"));
  const [norte] = await db.insert(sedes).values({ nombre: "Sede Norte", direccion: "Calle 98 # 49-20, Barranquilla" }).onConflictDoNothing().returning();
  const [centro] = await db.select().from(sedes).where(eq(sedes.nombre, "Sede Centro"));
  return { centro, norte: norte ?? (await db.select().from(sedes).where(eq(sedes.nombre, "Sede Norte")))[0] };
}

/**
 * Convenios de ejemplo: aseguradoras, planes, nomenclador (códigos tipo CUPS) y tarifas.
 * Los valores de cuota moderadora y precios son ILUSTRATIVOS: cada clínica carga los suyos.
 * Incremental: crea lo que falte por nombre/código, así sirve también en una base existente.
 */
async function sembrarConvenios() {
  const anio = Number(hoyISO().slice(0, 4));
  const desde = `${anio - 1}-01-01`;
  const esp = await db.select().from(especialidades);
  const espId = (n: string) => esp.find((e) => e.nombre === n)?.id ?? null;

  // [aseguradora, tipo, [[plan, cuota fija, copago %, factor de precio, sólo medicina general]]]
  const convenios: [string, "eps" | "prepagada", [string, number, number, number, boolean][]][] = [
    ["Sura EPS", "eps", [["General", 5000, 0, 0.7, false], ["Subsidiado", 0, 10, 0.6, true]]],
    ["Nueva EPS", "eps", [["General", 5000, 0, 0.65, false]]],
    ["Sanitas", "eps", [["General", 5000, 0, 0.7, false]]],
    ["Compensar", "eps", [["General", 5000, 0, 0.7, false]]],
    ["Colsanitas Prepagada", "prepagada", [["General", 28000, 0, 0.9, false]]],
  ];
  const catalogo: [string, string, string | null, number][] = [
    ["890201", "Consulta de primera vez por medicina general", "Medicina general", 60000],
    ["890301", "Consulta de control o seguimiento por medicina general", "Medicina general", 45000],
    ["890202", "Consulta de primera vez por medicina especializada", null, 120000],
    ["890302", "Consulta de control o seguimiento por medicina especializada", null, 90000],
    ["895100", "Electrocardiograma de ritmo o de superficie", "Cardiología", 70000],
  ];

  await db
    .insert(servicios)
    .values(catalogo.map(([codigo, nombre, e]) => ({ codigo, nombre, especialidadId: e ? espId(e) : null })))
    .onConflictDoNothing();
  const svs = await db.select().from(servicios).where(inArray(servicios.codigo, catalogo.map((c) => c[0])));
  const precioBase = (id: number) => catalogo.find((c) => c[0] === svs.find((s) => s.id === id)!.codigo)![3];
  const esGeneral = (id: number) => svs.find((s) => s.id === id)!.especialidadId === espId("Medicina general");

  const nuevas: (typeof tarifas.$inferInsert)[] = [];
  const conTarifa = new Set((await db.select({ k: sql<string>`${tarifas.servicioId} || '-' || coalesce(${tarifas.planId}, 0)` }).from(tarifas)).map((r) => r.k));
  const agregar = (servicioId: number, planId: number | null, precio: number) => {
    if (conTarifa.has(`${servicioId}-${planId ?? 0}`)) return;
    nuevas.push({ servicioId, planId, precio: (Math.round(precio / 100) * 100).toFixed(2), vigenteDesde: desde });
    // Aumento particular ya programado para el próximo año: así se ve cómo funciona la vigencia.
    if (!planId) nuevas.push({ servicioId, planId, precio: (Math.round((precio * 1.06) / 100) * 100).toFixed(2), vigenteDesde: `${anio + 1}-01-01` });
  };
  for (const s of svs) agregar(s.id, null, precioBase(s.id));

  for (const [nombre, tipo, pls] of convenios) {
    await db.insert(aseguradoras).values({ nombre, tipo }).onConflictDoNothing();
    const [a] = await db.select().from(aseguradoras).where(eq(aseguradoras.nombre, nombre));
    for (const [plan, copagoFijo, copagoPorcentaje, factor, soloGeneral] of pls) {
      await db.insert(planes).values({ aseguradoraId: a.id, nombre: plan }).onConflictDoNothing();
      const [p] = await db
        .update(planes)
        .set({ copagoFijo: copagoFijo.toFixed(2), copagoPorcentaje })
        .where(and(eq(planes.aseguradoraId, a.id), eq(planes.nombre, plan)))
        .returning();
      for (const s of svs) if (!soloGeneral || esGeneral(s.id)) agregar(s.id, p.id, precioBase(s.id) * factor);
    }
  }
  if (nuevas.length) {
    await db.insert(tarifas).values(nuevas);
    // Cierra la tarifa particular vieja donde se acaba de programar el aumento.
    await db.execute(sql`
      update ${tarifas} t set vigente_hasta = (n.vigente_desde - 1)
      from ${tarifas} n
      where t.plan_id is null and n.plan_id is null and t.servicio_id = n.servicio_id
        and n.vigente_desde > t.vigente_desde and t.vigente_hasta is null`);
  }

  // Turnos sin servicio: la consulta de su especialidad (general o especializada).
  await db.execute(sql`
    update ${turnos} t set servicio_id = s.id
    from ${profesionales} p, ${servicios} s
    where t.servicio_id is null and t.profesional_id = p.id
      and s.codigo = case when p.especialidad_id = ${espId("Medicina general")} then '890201' else '890202' end`);

  const todos = await db.select({ p: planes, a: aseguradoras }).from(planes).innerJoin(aseguradoras, eq(planes.aseguradoraId, aseguradoras.id));
  const ts = await db.select().from(tarifas);
  console.log(`✔ Convenios: ${todos.length} planes, ${svs.length} servicios, ${nuevas.length} tarifas nuevas.`);
  return { planes: todos, servicios: svs, tarifas: ts };
}

/**
 * Caja: cierres de los últimos 7 días (con su arqueo) y gastos fijos del mes.
 * Hoy queda sin abrir, para practicar la apertura. Sólo corre si no hay cajas.
 */
async function sembrarCaja() {
  if ((await db.select({ id: cajas.id }).from(cajas).limit(1)).length) return;
  const [cajero] = await db.select().from(usuarios).where(eq(usuarios.usuario, "recepcion"));
  if (!cajero) return;
  const base = 200000;
  const desglose = (monto: number): Conteo => {
    const c: Conteo = {};
    let resto = monto;
    for (const d of DENOMINACIONES) {
      const n = Math.floor(resto / d);
      if (n) c[d] = n;
      resto -= n * d;
    }
    return c;
  };
  let cierres = 0;
  for (const sede of await db.select().from(sedes).where(eq(sedes.activa, true))) {
    for (let d = -7; d <= -1; d++) {
      const dia = hoyISO(fechaEn(d, 12, 0));
      if (fechaEn(d, 12, 0).getUTCDay() === 0) continue; // domingo
      const { inicio, fin } = rangoDia(dia);
      const [caja] = await db.insert(cajas).values({ sedeId: sede.id, abiertaPor: cajero.id, abiertaEn: fechaEn(d, 7, 30), montoInicial: base.toFixed(2) }).returning();
      const cobros = await db
        .update(pagos)
        .set({ cajaId: caja.id })
        .where(and(eq(pagos.sedeId, sede.id), eq(pagos.estado, "pagado"), ne(pagos.metodo, "seguro"), isNull(pagos.cajaId), gte(pagos.fecha, inicio), lt(pagos.fecha, fin)))
        .returning();
      let gasto = 0;
      if (d % 3 === 0) {
        gasto = 35000;
        await db.insert(egresos).values({ sedeId: sede.id, cajaId: caja.id, fecha: fechaEn(d, 10, 15), categoria: "insumos", concepto: "Café, agua y elementos de aseo", monto: gasto.toFixed(2), metodo: "efectivo", registradoPor: cajero.id });
      }
      const esperado = base + cobros.filter((p) => p.metodo === "efectivo").reduce((a, p) => a + Number(p.monto), 0) - gasto;
      const faltante = d === -2 ? 2000 : 0; // un día con un error de cambio, para ver cómo se reporta
      const contado = esperado - faltante;
      await db
        .update(cajas)
        .set({
          cerradaPor: cajero.id,
          cerradaEn: fechaEn(d, 18, 5),
          efectivoEsperado: esperado.toFixed(2),
          efectivoContado: contado.toFixed(2),
          conteo: JSON.stringify(desglose(contado)),
          observaciones: faltante ? "Se dio mal un cambio de $2.000 a un paciente." : null,
        })
        .where(eq(cajas.id, caja.id));
      cierres++;
    }
    // Gastos fijos del mes, pagados por transferencia (no pasan por la caja).
    const inicioMes = `${hoyISO().slice(0, 8)}01`;
    const fijos: [typeof egresos.$inferInsert.categoria, string, number][] = [
      ["arriendo", `Arriendo ${sede.nombre}`, 1200000],
      ["nomina", "Nómina de recepción", 1500000],
      ["servicios", "Energía, agua e internet", 320000],
    ];
    await db.insert(egresos).values(
      fijos.map(([categoria, concepto, monto]) => ({
        sedeId: sede.id,
        fecha: new Date(`${inicioMes}T09:00:00${TZ_OFFSET}`),
        categoria,
        concepto,
        monto: monto.toFixed(2),
        metodo: "transferencia" as const,
        registradoPor: cajero.id,
      })),
    );
  }
  console.log(`✔ Caja: ${cierres} cierres de los últimos días y gastos fijos del mes.`);
}

/**
 * Paso 8: deja la cartera como en una clínica real. Lo de la EPS del mes pasado ya se facturó,
 * radicó y pagó (una con glosa); lo de este mes queda "por facturar" para practicar.
 */
async function sembrarFacturacion() {
  if ((await db.select({ id: schema.facturas.id }).from(schema.facturas).limit(1)).length) return;
  await db.update(organizacion).set({ codigoPrestador: "110010000001" }).where(isNull(organizacion.codigoPrestador));
  // Partes "seguro" antiguas sin aseguradora: la del plan del paciente.
  await db.execute(sql`
    update pagos p set aseguradora_id = pl.aseguradora_id
    from pacientes pa join planes pl on pl.id = pa.plan_id
    where p.paciente_id = pa.id and p.metodo = 'seguro' and p.aseguradora_id is null`);
  const inicioMes = rangoDia(`${hoyISO().slice(0, 7)}-01`).inicio.toISOString();
  // Lo de este mes vuelve a "pendiente": aún no se ha facturado.
  await db.execute(sql`update pagos set estado = 'pendiente' where metodo = 'seguro' and estado = 'pagado' and fecha >= ${inicioMes}`);

  const aseg = (await db.execute(sql`
    select distinct aseguradora_id as id from pagos
    where metodo = 'seguro' and estado <> 'anulado' and aseguradora_id is not null and fecha < ${inicioMes} order by 1`)) as unknown as { rows: { id: number }[] };
  const [admin] = await db.select({ id: schema.usuarios.id }).from(schema.usuarios).where(eq(schema.usuarios.usuario, "admin"));
  const hoy = hoyISO();
  const mesPasado = new Date(Date.parse(`${hoy.slice(0, 7)}-01T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  let n = 0;
  for (const { id } of aseg.rows) {
    n++;
    const glosa = n === 1; // la primera EPS paga con glosa del 10 %
    await db.execute(sql`
      with sel as (
        select id, monto from pagos where metodo = 'seguro' and estado <> 'anulado' and aseguradora_id = ${id} and fecha < ${inicioMes}
      ), f as (
        insert into facturas (consecutivo, aseguradora_id, periodo_desde, periodo_hasta, emitida_en, emitida_por, total, estado,
          radicada_en, numero_radicado, pagada_en, valor_pagado, glosa, observaciones)
        select ${n}, ${id}, (${mesPasado}::date - interval '29 days')::date, ${mesPasado}::date, ${`${hoy.slice(0, 7)}-02T10:00:00${TZ_OFFSET}`}, ${admin?.id ?? null},
          sum(monto), 'pagada', ${hoy.slice(0, 7) + "-03"}::date, ${"RAD-" + String(4810 + n).padStart(6, "0")}, ${hoy.slice(0, 7) + "-14"}::date,
          round(sum(monto) * ${glosa ? 0.9 : 1}), sum(monto) - round(sum(monto) * ${glosa ? 0.9 : 1}),
          ${glosa ? "Glosa parcial: 2 atenciones sin número de autorización." : null}
        from sel returning id
      )
      update pagos set factura_id = (select id from f), estado = 'pagado' where id in (select id from sel)`);
  }
  console.log(`✔ Facturación: ${n} facturas del mes pasado (radicadas y pagadas, una con glosa).`);
}

/**
 * Paso 9: la mitad de los pacientes con celular autorizó recordatorios por WhatsApp (registrado
 * como consentimiento en recepción) y algunos turnos futuros llegaron por el portal web.
 */
async function sembrarPortal() {
  if ((await db.select({ id: schema.consentimientos.id }).from(schema.consentimientos).limit(1)).length) return;
  await db.execute(sql`
    with elegidos as (
      select id from pacientes where telefono is not null and canal_recordatorio is null and id % 2 = 0
    ), c as (
      insert into consentimientos (paciente_id, tipo, version, aceptado, canal, fecha)
      select id, t, '2026-12', true, 'recepcion', now() - interval '20 days' from elegidos, unnest(array['tratamiento_datos', 'recordatorios']) t
    )
    update pacientes set canal_recordatorio = 'whatsapp' where id in (select id from elegidos)`);
  await db.execute(sql`
    update turnos set origen = 'portal', motivo = 'Reserva por internet'
    where id in (select id from turnos where inicio > now() and estado = 'pendiente' order by id limit 4)`);
  // Recordatorio 24 h antes para los turnos futuros de quienes lo autorizaron.
  await db.execute(sql`
    insert into recordatorios (turno_id, tipo, canal, destino, programado_para)
    select t.id, 'recordatorio_24h', 'whatsapp',
      case when length(regexp_replace(p.telefono, '\D', '', 'g')) = 10 then '57' || regexp_replace(p.telefono, '\D', '', 'g')
           else regexp_replace(p.telefono, '\D', '', 'g') end,
      t.inicio - interval '24 hours'
    from turnos t join pacientes p on p.id = t.paciente_id
    where p.canal_recordatorio = 'whatsapp' and t.inicio > now() and t.estado in ('pendiente', 'confirmado')
    on conflict do nothing`);
  console.log("✔ Portal: consentimientos de recordatorios, turnos web y recordatorios programados.");
}

/**
 * Paso 10: fisioterapia con paquetes. Una fisioterapeuta en la sede principal, el servicio CUPS
 * de terapia física, dos paquetes en el catálogo y un paciente a mitad de su paquete.
 */
async function sembrarPacks() {
  if ((await db.select({ id: schema.packs.id }).from(schema.packs).limit(1)).length) return;
  const q = async <T>(s: ReturnType<typeof sql>) => ((await db.execute(s)) as unknown as { rows: T[] }).rows;
  const [esp] = await q<{ id: number }>(sql`
    insert into especialidades (nombre) values ('Fisioterapia')
    on conflict (nombre) do update set activa = true returning id`);
  const [sede] = await q<{ id: number }>(sql`select id from sedes where activa order by id limit 1`);
  const [pro] = await q<{ id: number }>(sql`
    insert into profesionales (nombre, especialidad_id, registro, duracion_turno, max_sobreturnos)
    values ('Ft. Andrea Gómez', ${esp.id}, 'FT-40211', 45, 1) returning id`);
  await db.execute(sql`insert into profesional_sedes (profesional_id, sede_id) values (${pro.id}, ${sede.id})`);
  await db.execute(sql`
    insert into horarios (profesional_id, sede_id, dia_semana, hora_inicio, hora_fin)
    select ${pro.id}, ${sede.id}, d, '07:00', '13:00' from generate_series(1, 6) d`);
  const [srv] = await q<{ id: number }>(sql`
    insert into servicios (codigo, nombre, especialidad_id) values ('931000', 'Terapia física integral', ${esp.id})
    on conflict (codigo) do update set especialidad_id = excluded.especialidad_id returning id`);
  const anioPasado = Number(hoyISO().slice(0, 4)) - 1;
  await db.execute(sql`
    insert into tarifas (servicio_id, plan_id, precio, vigente_desde)
    select ${srv.id}, null, 50000, ${`${anioPasado}-01-01`}
    where not exists (select 1 from tarifas where servicio_id = ${srv.id})`);
  const [p10] = await q<{ id: number }>(sql`
    insert into packs (nombre, servicio_id, sesiones, precio, vigencia_dias) values
      ('10 sesiones de fisioterapia', ${srv.id}, 10, 420000, 90),
      ('5 sesiones de fisioterapia', ${srv.id}, 5, 225000, 45)
    returning id`);

  // Un paciente que compró hace 12 días: lunes, miércoles y viernes a las 8:00.
  const [pac] = await q<{ id: number }>(sql`select id from pacientes order by id offset 5 limit 1`);
  const compra = sumarDiasISO(hoyISO(), -12);
  const [pv] = await q<{ id: number }>(sql`
    with pago as (
      insert into pagos (paciente_id, sede_id, concepto, monto, metodo, estado, fecha)
      values (${pac.id}, ${sede.id}, 'Paquete: 10 sesiones de fisioterapia', 420000, 'tarjeta', 'pagado', ${`${compra}T09:30:00${TZ_OFFSET}`})
      returning id
    )
    insert into packs_vendidos (paciente_id, pack_id, profesional_id, sesiones, precio, vendido_en, vence_en, pago_id)
    select ${pac.id}, ${p10.id}, ${pro.id}, 10, 420000, ${`${compra}T09:30:00${TZ_OFFSET}`}, ${sumarDiasISO(compra, 90)}, id from pago
    returning id`);
  let n = 0;
  for (let f = sumarDiasISO(compra, 1); n < 10; f = sumarDiasISO(f, 1)) {
    const dia = new Date(`${f}T12:00:00Z`).getUTCDay();
    if (![1, 3, 5].includes(dia)) continue;
    n++;
    const pasado = f < hoyISO();
    const estado = !pasado ? "pendiente" : n === 3 ? "ausente" : "atendido";
    await db.execute(sql`
      insert into turnos (paciente_id, profesional_id, sede_id, inicio, duracion, motivo, estado, servicio_id, pack_vendido_id, codigo)
      values (${pac.id}, ${pro.id}, ${sede.id}, ${`${f}T08:00:00${TZ_OFFSET}`}, 45, 'Sesión de 10 sesiones de fisioterapia', ${estado}, ${srv.id}, ${pv.id},
        replace(gen_random_uuid()::text, '-', ''))`);
  }
  console.log("✔ Paquetes: fisioterapeuta, 2 paquetes en catálogo y un paciente a mitad de su paquete.");
}

/** Módulos de la plataforma: salas, servicios de dermatología, productos, preguntas frecuentes, numeración, chats y consumo. */
async function sembrarPlataforma() {
  const x = schema;
  if ((await db.select({ id: x.salas.id }).from(x.salas).limit(1)).length) return;
  const listaSedes = await db.select().from(sedes).orderBy(asc(sedes.id));
  const nombresSalas = VARIOS ? ["Consultorio 1", "Consultorio 2", "Consultorio 3", "Consultorio 4", "Cabina láser"] : ["Consultorio", "Cabina láser", "Sala de procedimientos"];
  const salasNuevas = await db.insert(x.salas).values(listaSedes.flatMap((s) => nombresSalas.map((nombre) => ({ sedeId: s.id, nombre, descripcion: nombre === "Cabina láser" ? "Láser CO2 y luz pulsada" : null })))).returning();

  // Consentimientos específicos (borradores: los revisa el asesor jurídico de la consulta).
  const base = (riesgos: string) => `Yo, {{paciente}}, identificado(a) con {{documento}}, declaro que {{profesional}}, de {{clinica}}, me explicó el procedimiento «{{procedimiento}}»: en qué consiste, para qué se hace, sus beneficios, sus alternativas y lo que puede pasar si decido no hacérmelo.\n\nRiesgos y molestias posibles: ${riesgos}\n\nInformé mis antecedentes, alergias, medicamentos y si estoy en embarazo o lactancia. Pude hacer preguntas y fueron resueltas. Entiendo que no se puede garantizar un resultado y que puedo retirar mi decisión antes del procedimiento.\n\nFecha: {{fecha}}.`;
  const plantillas = await db
    .insert(x.plantillasConsentimiento)
    .values([
      { tipo: "procedimiento", nombre: "Consentimiento para láser", texto: base("enrojecimiento, inflamación, costras, cambios de color de la piel (más probables en fototipos IV a VI), ampollas, infección y, rara vez, cicatriz.") },
      { tipo: "procedimiento", nombre: "Consentimiento para toxina botulínica", texto: base("dolor o morado en el sitio de aplicación, dolor de cabeza, asimetría, caída temporal del párpado o de la ceja y duración variable del efecto.") },
      { tipo: "procedimiento", nombre: "Consentimiento para biopsia de piel", texto: base("dolor, sangrado, infección, cicatriz y necesidad de un procedimiento adicional según el resultado.") },
    ])
    .returning();
  const derma = (await db.select().from(especialidades).where(eq(especialidades.nombre, "Dermatología")))[0]?.id ?? null;
  const cuidadosLaser = "Usa protector solar FPS 50 cada 3 horas.\nNo te expongas al sol durante 2 semanas.\nNo retires las costras.\nLava con agua fresca y jabón suave.";
  const nuevos = await db
    .insert(servicios)
    .values([
      { codigo: "DER-01", nombre: "Valoración dermatológica", especialidadId: derma, duracion: 30, precioPublico: true, preparacion: "Llega sin maquillaje y trae las cremas o medicamentos que usas." },
      { codigo: "DER-02", nombre: "Láser para manchas", especialidadId: derma, duracion: 60, plantillaConsentimientoId: plantillas[0].id, ivaPorcentaje: 19, preparacion: "No te expongas al sol la semana anterior ni uses autobronceante.", indicaciones: cuidadosLaser },
      { codigo: "DER-03", nombre: "Toxina botulínica", especialidadId: derma, duracion: 45, plantillaConsentimientoId: plantillas[1].id, ivaPorcentaje: 19, preparacion: "Evita el alcohol y los antiinflamatorios 3 días antes, salvo indicación médica.", indicaciones: "No te acuestes en las 4 horas siguientes.\nNo hagas ejercicio intenso ese día.\nNo masajees la zona." },
      { codigo: "DER-04", nombre: "Biopsia de piel", especialidadId: derma, duracion: 40, plantillaConsentimientoId: plantillas[2].id, agendableWhatsapp: false, indicaciones: "Mantén la zona seca 24 horas.\nCambia el apósito cada día.\nVuelve para retiro de puntos según lo indicado." },
      { codigo: "DER-05", nombre: "Control dermatológico", especialidadId: derma, duracion: 20, precioPublico: true },
    ])
    .onConflictDoNothing()
    .returning();
  const precios: Record<string, number> = { "DER-01": 250000, "DER-02": 650000, "DER-03": 1200000, "DER-04": 420000, "DER-05": 180000 };
  await db.insert(tarifas).values(nuevos.map((s) => ({ servicioId: s.id, planId: null, precio: precios[s.codigo].toFixed(2), vigenteDesde: `${Number(hoyISO().slice(0, 4)) - 1}-01-01` })));
  const laser = nuevos.find((s) => s.codigo === "DER-02")!;
  await db.insert(x.servicioSalas).values(salasNuevas.filter((s) => s.nombre === "Cabina láser").map((s) => ({ servicioId: laser.id, salaId: s.id })));

  if (!VARIOS) {
    // Las citas de la Dra. pasan a servicios de dermatología y a su consultorio.
    await db.execute(sql`update turnos t set servicio_id = s.id from profesionales p, servicios s where p.id = t.profesional_id and p.especialidad_id = ${derma}
      and s.codigo = case when t.motivo ilike 'l%ser%' then 'DER-02' when t.motivo ilike 'toxina%' then 'DER-03' when t.motivo ilike 'control%' then 'DER-05' else 'DER-01' end`);
    await db.execute(sql`update turnos t set sala_id = s.id from salas s, profesionales p where s.sede_id = t.sede_id and p.id = t.profesional_id and p.especialidad_id = ${derma} and s.nombre = 'Consultorio' and t.estado not in ('cancelado', 'reprogramado')`);
  }

  const [adm] = await db.select().from(usuarios).where(eq(usuarios.usuario, "admin"));
  const [recep] = await db.select().from(usuarios).where(eq(usuarios.usuario, "recepcion"));
  const [karen] = await db.select().from(usuarios).where(eq(usuarios.usuario, "asesora"));
  const validada = { validadaPor: adm.id, validadaEn: new Date() };
  await db.update(x.waReglas).set({ palabras: "horario,horarios,atienden,abierto,abren,cierran,que dias", respuesta: "Atendemos de lunes a viernes de 9:00 a. m. a 6:30 p. m. Los sábados, según agenda. No atendemos domingos ni festivos.", categoria: "horarios", ...validada }).where(eq(x.waReglas.nombre, "Horarios"));
  await db.insert(x.waReglas).values([
    { nombre: "¿Dónde están ubicados?", palabras: "ubicacion,ubicados,direccion,donde quedan,donde estan,como llego,parqueadero", respuesta: "Estamos en la Cra. 53 # 91-150, Riomar, Barranquilla. Hay parqueadero para pacientes.", categoria: "ubicacion", ...validada },
    { nombre: "Formas de pago", palabras: "formas de pago,medios de pago,tarjeta,transferencia,nequi,cuotas,pagar", respuesta: "Puedes pagar en efectivo, con tarjeta débito o crédito y por transferencia. Te entregamos factura electrónica.", categoria: "politicas", ...validada },
    { nombre: "Cancelar o llegar tarde", palabras: "llegar tarde,tarde a la cita,penalidad,politica de cancelacion", respuesta: "Puedes mover o cancelar tu cita sin costo hasta 24 horas antes. Si llegas más de 15 minutos tarde, es posible que tengamos que reprogramarla.", categoria: "politicas", ...validada },
    { nombre: "Preparación para láser", palabras: "preparacion laser,antes del laser,prepararme,me preparo", respuesta: "Antes del láser evita el sol y el autobronceante durante una semana y llega sin cremas en la zona. Si tomas medicamentos o tienes algún antecedente, cuéntaselo a la doctora en la valoración.", categoria: "preparacion", ...validada },
    { nombre: "Tratamiento láser", palabras: "laser,tratamiento laser,manchas con laser", respuesta: "Hacemos tratamientos con láser después de una valoración, en la que la doctora revisa tu piel y define si es adecuado para ti. ¿Quieres agendar la valoración? Escribe «agendar».", categoria: "general", ...validada },
  ]);

  const prods = await db
    .insert(x.productos)
    .values([
      { nombre: "Protector solar FPS 50 toque seco", codigo: "PS-50", categoria: "Protección solar", precio: "98000", costo: "61000", exentoIva: false, ivaPorcentaje: 19, stockMinimo: 6 },
      { nombre: "Limpiador facial suave", codigo: "LF-01", categoria: "Limpieza", precio: "72000", costo: "43000", exentoIva: false, ivaPorcentaje: 19, stockMinimo: 4 },
      { nombre: "Sérum vitamina C", codigo: "VC-15", categoria: "Antioxidantes", precio: "165000", costo: "102000", exentoIva: false, ivaPorcentaje: 19, stockMinimo: 5 },
      { nombre: "Toxina botulínica 100 U", codigo: "TB-100", categoria: "Insumos", tipo: "insumo", precio: "0", costo: "780000", stockMinimo: 3 },
    ])
    .returning();
  const stock = [24, 11, 4, 5];
  await db.insert(x.movimientosInventario).values(listaSedes.flatMap((s) => prods.map((p, i) => ({ productoId: p.id, sedeId: s.id, tipo: "entrada", cantidad: stock[i], precioUnitario: p.costo, lote: p.tipo === "insumo" ? "B24071" : null, venceEn: p.tipo === "insumo" ? sumarDiasISO(hoyISO(), 45) : null, nota: "Compra inicial", usuarioId: adm.id }))));

  await db.insert(x.feRangos).values({ factusId: 8, prefijo: "SETP", resolucion: "18760000001", desde: 990000000, hasta: 995000000, siguiente: 990000001, vigenteDesde: "2019-01-19", vigenteHasta: "2030-01-19" });
  await db.insert(x.configuracion).values({ clave: "emisor", valor: JSON.stringify({ razonSocial: "Consulta Dra. Angélica Gnecco (demostración)", nit: "900123456", dv: "8", direccion: "Cra. 53 # 91-150", municipio: "08001", telefono: "605 555 0100", email: "facturas@ejemplo.co", responsabilidad: "Responsable de IVA", reenvioAutomatico: true }), actualizadoPor: adm.id });

  await sembrarChats(recep.id, karen.id);
  const dias = Array.from({ length: Number(hoyISO().slice(8)) }, (_, i) => i);
  await db.insert(x.usoServiciosTerceros).values(
    dias.flatMap((d) => {
      const fecha = new Date(Date.now() - d * 86_400_000);
      return [
        { fecha, servicio: "stt", modulo: "historia", operacion: "dictado", modelo: "sandbox", segundos: 240 + rnd(300), costoUsd: 0.02 + Math.random() * 0.03, simulado: true },
        { fecha, servicio: "llm", modulo: "historia", operacion: "dictado", modelo: "sandbox", tokensEntrada: 3000 + rnd(2000), tokensSalida: 700, costoUsd: 0.0006 + Math.random() * 0.0004, simulado: true },
        { fecha, servicio: "whatsapp", modulo: "recordatorios", operacion: "plantilla", cantidad: 5 + rnd(8), costoUsd: 0.004 + Math.random() * 0.006, simulado: true },
      ];
    }),
  );
  console.log(`✔ Plataforma: ${salasNuevas.length} salas, ${nuevos.length} servicios de dermatología, ${prods.length} productos, preguntas frecuentes, numeración de prueba y chats.`);
}

/** Conversaciones de ejemplo para el embudo y la supervisión: buenas, regulares y una con alerta. */
async function sembrarChats(recepcion: number, karen: number) {
  const x = schema;
  type M = [quien: "p" | "b" | number, minutos: number, texto: string];
  const chats: { nombre: string; dia: number; eventos: string[]; cerrada?: boolean; m: M[] }[] = [
    { nombre: "Laura Cantillo", dia: 1, eventos: ["intencion_cita", "cita_agendada", "cita_confirmada"], cerrada: true, m: [["p", 0, "Hola, quiero agendar una cita"], ["b", 0, "¿Qué servicio necesitas?\n1. Valoración dermatológica\n2. Láser para manchas"], ["p", 1, "1"], ["b", 1, "Listo, tu cita quedó agendada."], ["p", 2, "Gracias"]] },
    { nombre: "Pedro Barrios", dia: 2, eventos: ["intencion_cita", "escalada", "tomada", "cita_agendada"], cerrada: true, m: [["p", 0, "Quiero una cita pero necesito que sea el sábado"], ["b", 0, "Le paso tu caso a una asesora."], [karen, 4, "Hola Pedro, buenas tardes, con mucho gusto. Tengo el sábado 9 a las 10:00 a. m. con la doctora, ¿te queda bien?"], ["p", 6, "Sí, perfecto"], [karen, 7, "Quedó agendada. Te llegará el recordatorio un día antes. Gracias por escribirnos."]] },
    { nombre: "Marcela Ospino", dia: 3, eventos: ["escalada", "tomada"], m: [["p", 0, "Llevo días esperando que me respondan, pésima atención"], ["b", 0, "Lamento lo que pasó. Le paso tu caso a una asesora."], [recepcion, 52, "ok"], ["p", 55, "¿Ok qué? Necesito mover mi cita"], [recepcion, 80, "no sé, tal vez mañana"]] },
    { nombre: "Iván Polo", dia: 4, eventos: ["intencion_cita"], cerrada: true, m: [["p", 0, "Hay disponibilidad para láser?"], ["b", 0, "Horarios disponibles para Láser para manchas:\n1. lunes, 09:00"], ["p", 3, "Lo pienso, gracias"]] },
    { nombre: "Sandra De la Hoz", dia: 5, eventos: [], cerrada: true, m: [["p", 0, "¿Dónde están ubicados?"], ["b", 0, "Estamos en la Cra. 53 # 91-150, Riomar, Barranquilla. Hay parqueadero para pacientes."], ["p", 1, "Gracias"]] },
    { nombre: "Rosa Meza", dia: 6, eventos: ["intencion_cita", "escalada", "tomada", "cita_agendada"], cerrada: true, m: [["p", 0, "Buenas, quiero una cita para mi hija de 8 años"], ["b", 0, "Le paso la conversación a una asesora."], [recepcion, 9, "Hola Rosa, claro que sí. Para menores debe venir un acompañante con el registro civil o la tarjeta de identidad. Tengo el martes a las 3:00 p. m."], ["p", 11, "Listo, el martes"], [recepcion, 13, "Agendada para el martes a las 3:00 p. m. Quedo atenta, gracias."]] },
  ];
  const turnosWa = await db.select({ id: turnos.id }).from(turnos).where(inArray(turnos.estado, ["atendido", "confirmado"])).limit(3);
  let usado = 0;
  for (const [n, c] of chats.entries()) {
    const inicio = new Date(Date.now() - c.dia * 86_400_000 - 3_600_000);
    const en = (min: number) => new Date(inicio.getTime() + min * 60_000);
    const asesora = c.m.map((m) => m[0]).findLast((q): q is number => typeof q === "number") ?? null;
    const ultimo = c.m.at(-1)!;
    const [conv] = await db
      .insert(x.waConversaciones)
      .values({ telefono: `5730055502${String(n + 10)}`, nombre: c.nombre, estado: c.cerrada ? "cerrada" : "abierta", modo: c.cerrada ? "bot" : asesora ? "humano" : "bot", asesoraId: asesora, inicioEn: inicio, ultimoMensajeEn: en(ultimo[1]), ultimoTexto: ultimo[2].slice(0, 160), simulada: true })
      .returning();
    const msjs = await db
      .insert(x.waMensajes)
      .values(c.m.map(([q, min, texto], i) => ({ conversacionId: conv.id, direccion: q === "p" ? "entrante" : "saliente", origen: q === "p" ? "paciente" : q === "b" ? "bot" : "asesora", usuarioId: typeof q === "number" ? q : null, texto, estado: q === "p" ? "recibido" : "simulado", fecha: new Date(en(min).getTime() + i * 1000) })))
      .returning();
    await db.insert(x.waEventos).values(["inicio", ...c.eventos].map((tipo, i) => ({ conversacionId: conv.id, tipo, fecha: en(i), turnoId: tipo.startsWith("cita_") ? (turnosWa[usado++ % Math.max(1, turnosWa.length)]?.id ?? null) : null, usuarioId: tipo === "tomada" ? asesora : null })));
    const ev = msjs.map((m) => ({ id: m.id, origen: m.origen as MensajeEval["origen"], usuarioId: m.usuarioId, texto: m.texto, fecha: m.fecha }));
    for (const quien of new Set(ev.filter((m) => m.origen !== "paciente").map((m) => m.usuarioId))) {
      const es = (m: MensajeEval) => (quien === null ? m.origen === "bot" : m.usuarioId === quien);
      const mias = ev.filter(es);
      const t = tiemposRespuesta(ev, es);
      const preguntas = ev.filter((m) => m.origen === "paciente").map((m) => m.texto);
      await db.insert(x.evaluacionesChat).values({ clave: `${conv.id}-${quien ?? "bot"}-${mias.at(-1)!.id}`, conversacionId: conv.id, asesoraId: quien, fecha: mias.at(-1)!.fecha, mensajes: mias.length, ...puntuarPorReglas(mias.map((m) => m.texto), preguntas), primeraRespuestaMin: t.primera, promedioRespuestaMin: t.promedio, molestia: preguntas.some(hayMolestia), modelo: "reglas" });
    }
    for (const a of detectarAlertas(ev, { escalada: c.eventos.includes("escalada"), abierta: false, umbralPrimeraMin: 10, umbralDesatencionMin: 30, ahora: new Date() }))
      await db.insert(x.alertasCalidad).values({ clave: `${conv.id}-${a.tipo}-${a.en.getTime()}`, conversacionId: conv.id, tipo: a.tipo, severidad: a.severidad, detalle: a.detalle, asesoraId: a.asesoraId, creadaEn: a.en });
  }
}

const sumarDiasISO = (ymd: string, dias: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

/** Un par de cajas y un mes «del software anterior», lejos de los meses que se comparan en las demás pruebas. */
async function sembrarAnterior() {
  if ((await db.select({ id: schema.cajasAnteriores.id }).from(schema.cajasAnteriores).limit(1)).length) return;
  const [sede] = await db.select({ id: schema.sedes.id }).from(schema.sedes).orderBy(schema.sedes.id).limit(1);
  await db.insert(schema.cajasAnteriores).values([
    { sedeId: sede.id, fecha: "2024-03-04", responsable: "Asesora Ficticia", abiertaEn: new Date("2024-03-04T09:00:00-05:00"), cerradaEn: new Date("2024-03-04T18:30:00-05:00"), recaudado: "1200000" },
    { sedeId: sede.id, fecha: "2024-03-05", responsable: "Asesora Ficticia", abiertaEn: new Date("2024-03-05T09:00:00-05:00"), cerradaEn: null, recaudado: "300000" },
  ]);
  await db.insert(schema.mesesAnteriores).values({ sedeId: sede.id, mes: "2024-03", ventas: "1500000", citas: 40, atendidas: 25, llegaron: 5, confirmadas: 1, sinConfirmar: 3, ausentes: 2, suspendidas: 4 });
}

/** Meses anteriores con atenciones cobradas y gastos, para que los gráficos de la administración tengan historia. */
async function sembrarHistorico() {
  if (VARIOS || (await db.select({ id: egresos.id }).from(egresos).where(eq(egresos.concepto, "Arriendo del consultorio")).limit(1)).length) return;
  const [[pro], [sede], [adm], pacs, svs] = await Promise.all([
    db.select().from(profesionales).orderBy(asc(profesionales.id)).limit(1),
    db.select().from(sedes).orderBy(asc(sedes.id)).limit(1),
    db.select().from(usuarios).where(eq(usuarios.usuario, "admin")),
    db.select({ id: pacientes.id }).from(pacientes),
    db.select({ id: servicios.id, nombre: servicios.nombre, precio: tarifas.precio }).from(servicios).innerJoin(tarifas, and(eq(tarifas.servicioId, servicios.id), isNull(tarifas.planId))).where(inArray(servicios.codigo, ["DER-01", "DER-02", "DER-03", "DER-05"])),
  ]);
  const mesActual = hoyISO().slice(0, 7);
  const desdeRecientes = Date.now() - 31 * 86_400_000; // desde ahí ya hay turnos sembrados
  for (let k = 6; k >= 0; k--) {
    const [a, m] = mesActual.split("-").map(Number);
    const base = new Date(Date.UTC(a, m - 1 - k, 1));
    const citas: (typeof turnos.$inferInsert)[] = [];
    for (let d = 1; d <= 28; d++) {
      const f = new Date(base.getTime() + (d - 1) * 86_400_000);
      if ([0, 6].includes(f.getUTCDay()) || f.getTime() > desdeRecientes) continue;
      for (let h = 0; h < 2 + rnd(2) + (k < 3 ? 1 : 0); h++)
        citas.push({ pacienteId: pick(pacs).id, profesionalId: pro.id, sedeId: sede.id, servicioId: pick(svs).id, inicio: new Date(`${f.toISOString().slice(0, 10)}T${String(9 + h).padStart(2, "0")}:00:00-05:00`), duracion: 45, motivo: "Consulta", estado: Math.random() < 0.9 ? "atendido" : "ausente" });
    }
    if (citas.length) {
      const ts = await db.insert(turnos).values(citas).returning();
      await db.insert(pagos).values(
        ts.filter((t) => t.estado === "atendido").map((t) => {
          const s = svs.find((q) => q.id === t.servicioId)!;
          return { pacienteId: t.pacienteId, turnoId: t.id, sedeId: sede.id, fecha: t.inicio, concepto: s.nombre, monto: s.precio, metodo: pick(["efectivo", "tarjeta", "tarjeta", "transferencia"] as const), estado: "pagado" as const };
        }),
      );
    }
    const dia = (n: number) => new Date(Math.min(base.getTime() + n * 86_400_000 + 15 * 3_600_000, Date.now()));
    await db.insert(egresos).values([
      { sedeId: sede.id, categoria: "arriendo", concepto: "Arriendo del consultorio", metodo: "transferencia", monto: "4200000", fecha: dia(2), registradoPor: adm.id },
      { sedeId: sede.id, categoria: "insumos", concepto: "Insumos de procedimientos", metodo: "transferencia", monto: String(1_500_000 + rnd(20) * 100_000), fecha: dia(9), registradoPor: adm.id },
    ]);
  }
  console.log("✔ Histórico de seis meses para los gráficos.");
}

/** Pacientes que dejaron de venir, para «Pacientes por recuperar». */
async function sembrarPorRecuperar() {
  const hace = (meses: number) => new Date(Date.now() - meses * 30.5 * 86_400_000).toISOString().slice(0, 10);
  await db
    .insert(pacientes)
    .values([
      { nombres: "Beatriz", apellidos: "Olarte Ficticia", documento: "90000001", telefono: "300 000 0011", canalRecordatorio: "whatsapp", ultimaAtencion: hace(4) },
      { nombres: "Camilo", apellidos: "Rueda Ficticio", documento: "90000002", telefono: "300 000 0012", canalRecordatorio: "whatsapp", ultimaAtencion: hace(8) },
      { nombres: "Dora", apellidos: "Lemus Ficticia", documento: "90000003", telefono: "300 000 0013", ultimaAtencion: hace(14) },
    ])
    .onConflictDoNothing();
}

async function main() {
  // Los datos de demostración (pacientes ficticios) nunca deben ir a la base real por accidente.
  // Para una base de pruebas en Neon (p. ej. una rama "demo") hay que pedirlo explícitamente.
  if (process.env.DATABASE_URL && !process.argv.includes("--demo"))
    throw new Error("DATABASE_URL apunta a Neon: para producción usa `npm run db:init`. Para cargar la demostración en una base de pruebas: `npm run db:seed -- --demo`.");
  const ya = await db.select({ id: profesionales.id }).from(profesionales).limit(1);
  if (ya.length) {
    console.log("Datos clínicos ya sembrados; se omiten.");
    await sembrarConvenios();
    await sembrarUsuarios();
    await sembrarCaja();
    await sembrarFacturacion();
    await sembrarPortal();
    await sembrarPacks();
    await sembrarPlataforma();
    await sembrarHistorico();
    await sembrarAnterior();
    await sembrarPorRecuperar();
    await sembrarEjemplo();
    return;
  }

  const { centro, norte } = await sembrarSedes();
  const esp = await db
    .insert(especialidades)
    .values(["Cardiología", "Medicina general", "Medicina interna", "Pediatría", "Dermatología", "Ginecología", "Odontología", "Fisioterapia"].map((nombre) => ({ nombre })))
    .returning();
  const espId = (n: string) => esp.find((e) => e.nombre === n)!.id;
  const conv = await sembrarConvenios();
  const servicioDe = (especialidadId: number) => conv.servicios.find((s) => s.codigo === (especialidadId === espId("Medicina general") ? "890201" : "890202"))!;
  /** Precio de un servicio para un plan en una fecha; si el plan no lo cubre, particular. */
  const precioEn = (servicioId: number, planId: number | null, fecha: string) =>
    conv.tarifas.find(
      (t) => t.servicioId === servicioId && t.planId === planId && t.vigenteDesde <= fecha && (!t.vigenteHasta || t.vigenteHasta >= fecha),
    );

  // Por defecto la clínica tiene una sola profesional: la Dra. Angélica Gnecco.
  // Las pruebas automáticas necesitan varios médicos (SEED_VARIOS_PROFESIONALES=1, lo pone e2e/preparar-db.ts).
  const varios = process.env.SEED_VARIOS_PROFESIONALES === "1";
  const pros = await db
    .insert(profesionales)
    .values(
      varios
        ? [
            { nombre: "Dra. Rania Salem", especialidadId: espId("Cardiología"), registro: "RM-10234", email: "rsalem@clinica.co", duracionTurno: 30 },
            { nombre: "Dr. Hazem Ragheb", especialidadId: espId("Medicina general"), registro: "RM-20871", email: "hragheb@clinica.co", duracionTurno: 20 },
            { nombre: "Dr. Samy El-Adl", especialidadId: espId("Medicina interna"), registro: "RM-31145", email: "selad@clinica.co", duracionTurno: 30 },
            { nombre: "Dra. Lucía Prieto", especialidadId: espId("Pediatría"), registro: "RM-41902", email: "lprieto@clinica.co", duracionTurno: 20 },
          ]
        : [{ nombre: "Dra. Angélica Gnecco", especialidadId: espId("Dermatología"), registro: "RM-00000", email: "agnecco@clinica.co", duracionTurno: 30 }],
    )
    .returning();

  // Con varios médicos: Rania y Lucía atienden en las dos sedes; Hazem sólo en Centro; Samy sólo en Norte.
  const sedesDe: Record<number, number[]> = Object.fromEntries(
    pros.map((p, i) => [p.id, varios ? [[centro.id, norte.id], [centro.id], [norte.id], [centro.id, norte.id]][i] : [centro.id, norte.id]]),
  );
  await db.insert(profesionalSedes).values(pros.flatMap((p) => sedesDe[p.id].map((sedeId) => ({ profesionalId: p.id, sedeId }))));

  // Horarios de atención: [profesional, sede, días (1=lun … 6=sáb), desde, hasta]
  const [rania, hazem, samy, lucia] = pros;
  const plan: [number, number, number[], string, string][] = varios
    ? [
        [rania.id, centro.id, [1, 3, 5], "08:00", "12:00"],
        [rania.id, centro.id, [1, 3, 5], "14:00", "17:00"],
        [rania.id, norte.id, [2, 4], "08:00", "12:00"],
        [rania.id, norte.id, [2, 4], "14:00", "17:00"],
        [hazem.id, centro.id, [1, 2, 3, 4, 5], "07:00", "12:00"],
        [hazem.id, centro.id, [1, 2, 3, 4, 5], "13:00", "17:00"],
        [hazem.id, centro.id, [6], "08:00", "12:00"],
        [samy.id, norte.id, [1, 2, 3, 4, 5], "08:00", "12:00"],
        [samy.id, norte.id, [1, 2, 3, 4, 5], "14:00", "18:00"],
        [lucia.id, centro.id, [1, 2, 3], "08:00", "13:00"],
        [lucia.id, norte.id, [4, 5], "08:00", "13:00"],
        [lucia.id, norte.id, [4, 5], "14:00", "17:00"],
      ]
    : [
        [rania.id, centro.id, [1, 2, 3, 4, 5], "09:00", "12:30"],
        [rania.id, centro.id, [1, 2, 3, 4, 5], "14:00", "18:30"],
        [rania.id, norte.id, [6], "08:00", "12:00"],
      ];  const franjas = await db
    .insert(horarios)
    .values(plan.flatMap(([profesionalId, sedeId, dias, horaInicio, horaFin]) => dias.map((diaSemana) => ({ profesionalId, sedeId, diaSemana, horaInicio, horaFin }))))
    .returning();

  // Festivos de Colombia del año actual y el siguiente
  const anio = Number(hoyISO().slice(0, 4));
  const festivos = [...festivosColombia(anio), ...festivosColombia(anio + 1)];
  await db.insert(bloqueos).values(festivos.map((f) => ({ tipo: "feriado" as const, desde: f.fecha, hasta: f.fecha, motivo: `Festivo: ${f.nombre}` })));
  const esFestivo = new Set(festivos.map((f) => f.fecha));

  const pacs = await db
    .insert(pacientes)
    .values(
      Array.from({ length: 28 }, (_, i) => {
        const n = nombres[i % nombres.length];
        const a1 = pick(apellidos);
        const a2 = pick(apellidos);
        const año = 1950 + rnd(60);
        return {
          nombres: n,
          apellidos: `${a1} ${a2}`,
          documento: String(10_000_000 + i * 731_219),
          fechaNacimiento: `${año}-${String(1 + rnd(12)).padStart(2, "0")}-${String(1 + rnd(28)).padStart(2, "0")}`,
          sexo: i % 2 ? "M" : "F",
          telefono: `+57 3${rnd(3)}${rnd(10)} ${100 + rnd(900)} ${1000 + rnd(9000)}`,
          email: `${n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}.${a1.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}@correo.com`,
          planId: i % 5 === 0 ? null : pick(conv.planes).p.id, // 1 de cada 5, particular
          numeroAfiliado: String(rnd(10_000_000)),
          grupoSanguineo: pick(grupos),
          fototipo: 2 + (i % 4),
          municipio: "Barranquilla",
          municipioCodigo: "08001",
          emergenciaNombre: `${nombres[(i + 5) % nombres.length]} ${a1}`,
          emergenciaParentesco: pick(["madre", "hermano", "esposo", "hija"]),
          emergenciaTelefono: `3${rnd(3)}${rnd(10)}${1000000 + rnd(8999999)}`,
          alergias: i % 5 === 0 ? "Penicilina" : i % 7 === 0 ? "AINEs" : null,
          antecedentes: i % 3 === 0 ? "HTA en tratamiento. Padre con diabetes tipo 2." : null,
        };
      }),
    )
    .returning();

  // Turnos: últimos 30 días (atendidos / ausentes) + próximos 14 días (pendientes / confirmados).
  // Cada turno cae en un hueco real del horario del profesional (y en la sede de ese horario).
  const valoresTurnos: (typeof turnos.$inferInsert)[] = [];
  for (let d = -30; d <= 14; d++) {
    const base = fechaEn(d, 12, 0);
    const dia = base.getUTCDay();
    if (esFestivo.has(hoyISO(base))) continue;
    const cantidad = d === 0 ? 12 : 4 + rnd(6);
    const usados = new Set<string>();
    for (let k = 0; k < cantidad; k++) {
      const pro = pick(pros);
      const bloques = franjas.filter((f) => f.profesionalId === pro.id && f.diaSemana === dia);
      if (!bloques.length) continue;
      const b = pick(bloques);
      const [h0, m0] = b.horaInicio.split(":").map(Number);
      const [h1, m1] = b.horaFin.split(":").map(Number);
      const huecos = Math.floor((h1 * 60 + m1 - (h0 * 60 + m0)) / pro.duracionTurno);
      const minutos = h0 * 60 + m0 + rnd(huecos) * pro.duracionTurno;
      const hora = Math.floor(minutos / 60);
      const min = minutos % 60;
      const clave = `${pro.id}-${minutos}`;
      if (usados.has(clave)) continue;
      usados.add(clave);
      let estado: (typeof turnos.$inferInsert)["estado"];
      if (d < 0) estado = Math.random() < 0.85 ? "atendido" : pick(["ausente", "cancelado"] as const);
      else if (d === 0 && !VARIOS) {
        // El día de hoy se ve vivo a cualquier hora: lo pasado atendido, alguien en sala y lo demás por venir.
        const falta = (fechaEn(0, hora, min).getTime() - Date.now()) / 60_000;
        estado = falta < -45 ? "atendido" : falta < -5 ? "en_atencion" : falta < 30 ? "en_sala" : pick(["confirmado", "confirmado", "pendiente"] as const);
      } else if (d === 0) estado = hora < 11 ? "atendido" : hora < 12 ? "en_sala" : pick(["confirmado", "pendiente"] as const);
      else estado = pick(["confirmado", "pendiente"] as const);
      valoresTurnos.push({
        pacienteId: pick(pacs).id,
        profesionalId: pro.id,
        sedeId: b.sedeId,
        inicio: fechaEn(d, hora, min),
        duracion: pro.duracionTurno,
        motivo: pick(motivos),
        estado,
        servicioId: servicioDe(pro.especialidadId).id,
      });
    }
  }
  // Siempre hay algo "Por cobrar" en la primera sede, aunque el sorteo no la toque o hoy sea festivo.
  const primera = Math.min(...franjas.map((f) => f.sedeId));
  const deLaPrimera = pros.find((p) => franjas.some((f) => f.sedeId === primera && f.profesionalId === p.id))!;
  valoresTurnos.push({ pacienteId: pacs[5].id, profesionalId: deLaPrimera.id, sedeId: primera, inicio: fechaEn(0, 6, 0), duracion: deLaPrimera.duracionTurno, motivo: pick(motivos), estado: "atendido", servicioId: servicioDe(deLaPrimera.especialidadId).id });
  const ts = await db.insert(turnos).values(valoresTurnos).returning();

  // Una consulta (evolución) y un pago por cada turno atendido
  const atendidos = ts.filter((t) => t.estado === "atendido");
  if (atendidos.length) {
    await db.insert(consultas).values(
      atendidos.map((t) => {
        const [cie, dx] = pick(diagnosticos);
        return {
          pacienteId: t.pacienteId,
          profesionalId: t.profesionalId,
          turnoId: t.id,
          fecha: t.inicio,
          motivo: t.motivo ?? "Consulta",
          enfermedadActual: VARIOS ? "Síntomas de inicio hace 3 días, sin fiebre." : "Cuadro de varios meses de evolución, que aumenta con el sol y el calor.",
          anamnesis: VARIOS ? "Niega otros síntomas." : "Uso irregular de protector solar. Niega embarazo.",
          examenFisico: VARIOS ? "Buen estado general. Ruidos cardíacos rítmicos, sin soplos. Abdomen blando." : "Buen estado general. Lesiones descritas en el mapa corporal, sin signos de sobreinfección.",
          diagnostico: dx,
          codigoCie10: cie,
          tratamiento: VARIOS ? "Hidratación, control en 30 días. Se solicitan exámenes de laboratorio." : "Fotoprotección estricta, limpieza suave e hidratación. Control en 6 semanas.",
          receta: cie === "I10" ? "Losartán 50 mg — 1 tableta cada 12 horas" : VARIOS ? "Acetaminofén 500 mg — 1 tableta cada 8 horas por 5 días" : "Protector solar FPS 50 — aplicar cada 3 horas",
          presionSistolica: 105 + rnd(40),
          presionDiastolica: 65 + rnd(25),
          frecuenciaCardiaca: 60 + rnd(45),
          temperatura: (36 + Math.random() * 1.6).toFixed(1),
          saturacion: 93 + rnd(7),
          peso: (50 + Math.random() * 40).toFixed(1),
          talla: 150 + rnd(40),
        };
      }),
    );
    // Cobros con el tarifario, igual que la caja: el paciente paga su parte y la de la EPS queda
    // pendiente. Los atendidos de hoy quedan sin cobrar para verlos en "Por cobrar".
    const filas: (typeof pagos.$inferInsert)[] = [];
    for (const t of atendidos.filter((t) => hoyISO(t.inicio) < hoyISO())) {
      const pac = pacs.find((p) => p.id === t.pacienteId)!;
      const fecha = hoyISO(t.inicio);
      const s = conv.servicios.find((x) => x.id === t.servicioId)!;
      const cob = conv.planes.find((x) => x.p.id === pac.planId);
      const delPlan = cob && precioEn(s.id, cob.p.id, fecha);
      const precio = Number((delPlan ?? precioEn(s.id, null, fecha))!.precio);
      const parte = delPlan ? repartir(precio, Number(cob.p.copagoFijo), cob.p.copagoPorcentaje) : { paciente: precio, aseguradora: 0 };
      const base = { pacienteId: t.pacienteId, turnoId: t.id, sedeId: t.sedeId, fecha: t.inicio };
      if (parte.paciente > 0)
        filas.push({ ...base, concepto: `${s.codigo} ${s.nombre} · ${delPlan ? "copago" : "particular"}`, monto: parte.paciente.toFixed(2), metodo: pick(["efectivo", "tarjeta", "transferencia"] as const), estado: "pagado" });
      if (parte.aseguradora > 0)
        filas.push({ ...base, concepto: `${s.codigo} ${s.nombre} · a cargo de ${cob!.a.nombre}`, monto: parte.aseguradora.toFixed(2), metodo: "seguro", estado: "pendiente", aseguradoraId: cob!.a.id });
    }
    if (filas.length) await db.insert(pagos).values(filas);
  }

  console.log(`✔ Sembrados: ${pros.length} profesionales, ${pacs.length} pacientes, ${ts.length} turnos, ${atendidos.length} consultas.`);
  await sembrarUsuarios();
  await sembrarCaja();
  await sembrarFacturacion();
  await sembrarPortal();
  await sembrarPacks();
  await sembrarPlataforma();
  await sembrarHistorico();
  await sembrarAnterior();
  await sembrarPorRecuperar();
  await sembrarEjemplo();
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

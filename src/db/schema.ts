import {
  doublePrecision,
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/* ───────────── Enums ───────────── */

export const estadoTurno = pgEnum("estado_turno", [
  "pendiente", // reservado, sin confirmar
  "confirmado", // el paciente confirmó asistencia
  "en_sala", // llegó y está en sala de espera
  "atendido", // la consulta terminó
  "ausente", // no vino (no-show)
  "cancelado",
]);

export const metodoPago = pgEnum("metodo_pago", [
  "efectivo",
  "tarjeta",
  "transferencia",
  "seguro", // lo paga la EPS / obra social / prepagada
]);

export const estadoPago = pgEnum("estado_pago", ["pagado", "pendiente", "anulado"]);

/** Por dónde recibe recordatorios el paciente (Paso 9). */
export const canalRecordatorio = pgEnum("canal_recordatorio", ["email", "whatsapp"]);

/* ───────────── Organización y sedes (Paso 3: multiclínica) ───────────── */

/** La empresa dueña del sistema. Una sola fila: una organización por instalación. */
export const organizacion = pgTable("organizacion", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 120 }).notNull(),
  nit: varchar("nit", { length: 30 }), // identificación tributaria
  codigoPrestador: varchar("codigo_prestador", { length: 20 }), // código de habilitación (REPS), va en los RIPS
  telefono: varchar("telefono", { length: 30 }),
  email: varchar("email", { length: 120 }),
  direccion: varchar("direccion", { length: 200 }),
});

/**
 * Cada clínica física. Pacientes y profesionales se COMPARTEN entre sedes (continuidad de
 * atención); turnos y caja PERTENECEN a una sede.
 */
export const sedes = pgTable("sedes", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 80 }).notNull().unique(),
  direccion: varchar("direccion", { length: 200 }),
  telefono: varchar("telefono", { length: 30 }),
  activa: boolean("activa").notNull().default(true),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Catálogo de especialidades: evita "Cardiologia", "cardiología" y "Cardiología" como tres distintas. */
export const especialidades = pgTable("especialidades", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 80 }).notNull().unique(),
  activa: boolean("activa").notNull().default(true),
});

/* ───────────── Convenios y tarifas (Paso 5) ───────────── */

export const tipoAseguradora = pgEnum("tipo_aseguradora", [
  "eps", // régimen contributivo / subsidiado
  "prepagada", // medicina prepagada
  "poliza", // póliza de salud de una aseguradora
  "otro", // ARL, SOAT, convenios con empresas…
]);

/** Entidad que paga parte de la atención: EPS, prepagada, póliza (la "obra social" del video). */
export const aseguradoras = pgTable("aseguradoras", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 80 }).notNull().unique(),
  nit: varchar("nit", { length: 30 }),
  tipo: tipoAseguradora("tipo").notNull().default("eps"),
  activa: boolean("activa").notNull().default(true),
});

/**
 * Plan de una aseguradora (ej. Sura EPS · Contributivo cat. A). Define cuánto paga el paciente:
 * un valor fijo (cuota moderadora) + un porcentaje del precio (copago).
 */
export const planes = pgTable(
  "planes",
  {
    id: serial("id").primaryKey(),
    aseguradoraId: integer("aseguradora_id")
      .notNull()
      .references(() => aseguradoras.id, { onDelete: "cascade" }),
    nombre: varchar("nombre", { length: 80 }).notNull(),
    copagoFijo: numeric("copago_fijo", { precision: 12, scale: 2 }).notNull().default("0"),
    copagoPorcentaje: integer("copago_porcentaje").notNull().default(0), // 0–100
    activo: boolean("activo").notNull().default(true),
  },
  (t) => [uniqueIndex("planes_aseguradora_nombre_idx").on(t.aseguradoraId, t.nombre)],
);

/** Nomenclador: catálogo de prestaciones que se cobran (en Colombia, códigos CUPS). */
export const servicios = pgTable("servicios", {
  id: serial("id").primaryKey(),
  codigo: varchar("codigo", { length: 20 }).notNull().unique(),
  nombre: varchar("nombre", { length: 160 }).notNull(),
  especialidadId: integer("especialidad_id").references(() => especialidades.id), // null = cualquier especialidad
  activo: boolean("activo").notNull().default(true),
});

/**
 * Precio de un servicio para un plan (planId null = tarifa particular), con vigencia.
 * Los precios nunca se sobrescriben: un aumento crea una fila nueva y cierra la anterior,
 * así un cobro de marzo siempre se puede recalcular con el precio de marzo.
 */
export const tarifas = pgTable(
  "tarifas",
  {
    id: serial("id").primaryKey(),
    servicioId: integer("servicio_id")
      .notNull()
      .references(() => servicios.id, { onDelete: "cascade" }),
    planId: integer("plan_id").references(() => planes.id, { onDelete: "cascade" }),
    precio: numeric("precio", { precision: 12, scale: 2 }).notNull(),
    vigenteDesde: date("vigente_desde").notNull(),
    vigenteHasta: date("vigente_hasta"), // null = sigue vigente
  },
  (t) => [index("tarifas_servicio_plan_idx").on(t.servicioId, t.planId, t.vigenteDesde)],
);

/* ───────────── Profesionales (médicos) ───────────── */

export const profesionales = pgTable("profesionales", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 120 }).notNull(),
  especialidadId: integer("especialidad_id")
    .notNull()
    .references(() => especialidades.id),
  registro: varchar("registro", { length: 40 }), // registro médico / matrícula
  email: varchar("email", { length: 120 }),
  telefono: varchar("telefono", { length: 30 }),
  duracionTurno: integer("duracion_turno").notNull().default(30), // minutos
  maxSobreturnos: integer("max_sobreturnos").notNull().default(2), // turnos extra permitidos por día
  porcentajeHonorario: integer("porcentaje_honorario").notNull().default(60), // % de lo facturado que le corresponde (Paso 8)
  activo: boolean("activo").notNull().default(true),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────── Pacientes ───────────── */

export const pacientes = pgTable(
  "pacientes",
  {
    id: serial("id").primaryKey(),
    nombres: varchar("nombres", { length: 80 }).notNull(),
    apellidos: varchar("apellidos", { length: 80 }).notNull(),
    tipoDocumento: varchar("tipo_documento", { length: 10 }).notNull().default("CC"),
    documento: varchar("documento", { length: 30 }).notNull().unique(),
    fechaNacimiento: date("fecha_nacimiento"),
    sexo: varchar("sexo", { length: 1 }), // F | M | O
    telefono: varchar("telefono", { length: 30 }),
    email: varchar("email", { length: 120 }),
    direccion: varchar("direccion", { length: 200 }),
    planId: integer("plan_id").references(() => planes.id, { onDelete: "set null" }), // null = particular
    numeroAfiliado: varchar("numero_afiliado", { length: 40 }),
    grupoSanguineo: varchar("grupo_sanguineo", { length: 4 }),
    alergias: text("alergias"),
    antecedentes: text("antecedentes"), // personales y familiares
    // Por dónde recibe recordatorios (Paso 9). null = no quiere recibirlos. Requiere consentimiento.
    canalRecordatorio: canalRecordatorio("canal_recordatorio"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pacientes_apellidos_idx").on(t.apellidos)],
);

/* ───────────── Turnos (agenda / citas) ───────────── */

export const turnos = pgTable(
  "turnos",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    inicio: timestamp("inicio", { withTimezone: true }).notNull(),
    duracion: integer("duracion").notNull().default(30), // minutos
    motivo: varchar("motivo", { length: 200 }),
    estado: estadoTurno("estado").notNull().default("pendiente"),
    sobreturno: boolean("sobreturno").notNull().default(false), // turno extra encima de otro (urgencias)
    servicioId: integer("servicio_id").references(() => servicios.id), // qué se le va a cobrar
    notas: text("notas"),
    origen: varchar("origen", { length: 12 }).notNull().default("recepcion"), // recepcion | portal (Paso 9)
    // Si es una sesión de un paquete prepagado (Paso 10): no se cobra aparte.
    packVendidoId: integer("pack_vendido_id").references((): AnyPgColumn => packsVendidos.id), // tipo explícito: referencia circular turnos ↔ pagos ↔ packs
    // Código secreto con el que el paciente ve, confirma o cancela su turno sin iniciar sesión.
    codigo: varchar("codigo", { length: 32 }).unique(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("turnos_inicio_idx").on(t.inicio),
    index("turnos_profesional_inicio_idx").on(t.profesionalId, t.inicio),
    index("turnos_paciente_idx").on(t.pacienteId),
    index("turnos_sede_inicio_idx").on(t.sedeId, t.inicio),
    index("turnos_pack_idx").on(t.packVendidoId),
  ],
);

/* ───────────── Consultas (evoluciones de la historia clínica) ───────────── */

export const consultas = pgTable(
  "consultas",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id),
    turnoId: integer("turno_id").references(() => turnos.id, { onDelete: "set null" }),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    // SOAP: Subjetivo, Objetivo, Análisis, Plan
    motivo: varchar("motivo", { length: 200 }).notNull(),
    anamnesis: text("anamnesis"), // S: lo que cuenta el paciente
    examenFisico: text("examen_fisico"), // O: lo que observa el médico
    diagnostico: varchar("diagnostico", { length: 200 }), // A: diagnóstico
    codigoCie10: varchar("codigo_cie10", { length: 10 }),
    tratamiento: text("tratamiento"), // P: plan / indicaciones
    receta: text("receta"),
    // Signos vitales
    presionSistolica: integer("presion_sistolica"),
    presionDiastolica: integer("presion_diastolica"),
    frecuenciaCardiaca: integer("frecuencia_cardiaca"),
    temperatura: numeric("temperatura", { precision: 4, scale: 1 }),
    saturacion: integer("saturacion"),
    peso: numeric("peso", { precision: 5, scale: 1 }), // kg
    talla: integer("talla"), // cm
    // Historia clínica estructurada (Res. 1995/1999). Todas opcionales: las consultas anteriores quedan con NULL
    // y la huella las ignora (concat_ws salta los NULL), así que su firma sigue siendo válida.
    frecuenciaRespiratoria: integer("frecuencia_respiratoria"),
    antecedentes: text("antecedentes"), // personales, familiares, quirúrgicos, farmacológicos (foto del momento)
    revisionSistemas: text("revision_sistemas"),
    analisis: text("analisis"), // A del SOAP: razonamiento clínico
    diagnosticosRelacionados: text("diagnosticos_relacionados"), // una línea por diagnóstico: "CIE10 — descripción"
    tipoDiagnostico: varchar("tipo_diagnostico", { length: 20 }), // impresion | nuevo | repetido
    finalidad: varchar("finalidad", { length: 30 }),
    causaExterna: varchar("causa_externa", { length: 30 }),
    ordenes: text("ordenes"), // exámenes y procedimientos solicitados
    incapacidadDias: integer("incapacidad_dias"),
    remision: text("remision"), // interconsulta / remisión
    recomendaciones: text("recomendaciones"), // signos de alarma y cuidados
    control: varchar("control", { length: 100 }), // "Control en 8 días"
    // Firma (Paso 7): las llena un trigger de la base al insertar. La huella es el SHA-256 del
    // contenido; si alguien cambia la consulta por fuera del sistema, deja de coincidir.
    firmadaEn: timestamp("firmada_en", { withTimezone: true }),
    huella: varchar("huella", { length: 64 }),
  },
  (t) => [index("consultas_paciente_fecha_idx").on(t.pacienteId, t.fecha)],
);

/* ───────────── Caja diaria (Paso 6) ───────────── */

/**
 * Una "sesión" de caja: se abre con una base en efectivo y se cierra con el arqueo
 * (contar el efectivo y compararlo con lo que el sistema dice que debería haber).
 * Una sola caja abierta por sede a la vez.
 */
export const cajas = pgTable(
  "cajas",
  {
    id: serial("id").primaryKey(),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    abiertaPor: integer("abierta_por")
      .notNull()
      .references(() => usuarios.id),
    abiertaEn: timestamp("abierta_en", { withTimezone: true }).notNull().defaultNow(),
    montoInicial: numeric("monto_inicial", { precision: 12, scale: 2 }).notNull(), // base para dar cambio
    cerradaPor: integer("cerrada_por").references(() => usuarios.id),
    cerradaEn: timestamp("cerrada_en", { withTimezone: true }),
    // Foto del arqueo al cerrar: no se recalcula después aunque cambien los datos.
    efectivoEsperado: numeric("efectivo_esperado", { precision: 12, scale: 2 }),
    efectivoContado: numeric("efectivo_contado", { precision: 12, scale: 2 }),
    conteo: text("conteo"), // JSON con la cantidad de billetes y monedas de cada denominación
    observaciones: text("observaciones"),
  },
  (t) => [
    uniqueIndex("cajas_una_abierta_por_sede").on(t.sedeId).where(sql`${t.cerradaEn} is null`),
    index("cajas_sede_apertura_idx").on(t.sedeId, t.abiertaEn),
  ],
);

export const categoriaEgreso = pgEnum("categoria_egreso", [
  "insumos", // material médico, papelería
  "servicios", // luz, agua, internet, aseo
  "arriendo",
  "nomina", // sueldos y seguridad social
  "honorarios", // pagos a profesionales
  "mantenimiento",
  "impuestos",
  "otros",
]);

/** Gastos de la clínica. Si se pagan en efectivo salen de la caja abierta y bajan el arqueo. */
export const egresos = pgTable(
  "egresos",
  {
    id: serial("id").primaryKey(),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    cajaId: integer("caja_id").references(() => cajas.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    categoria: categoriaEgreso("categoria").notNull(),
    concepto: varchar("concepto", { length: 160 }).notNull(),
    proveedor: varchar("proveedor", { length: 120 }),
    monto: numeric("monto", { precision: 12, scale: 2 }).notNull(),
    metodo: metodoPago("metodo").notNull().default("efectivo"),
    anulado: boolean("anulado").notNull().default(false),
    registradoPor: integer("registrado_por").references(() => usuarios.id),
  },
  (t) => [index("egresos_sede_fecha_idx").on(t.sedeId, t.fecha)],
);

/* ───────────── Pagos (caja / facturación) ───────────── */

export const pagos = pgTable(
  "pagos",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    turnoId: integer("turno_id").references(() => turnos.id, { onDelete: "set null" }),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    concepto: varchar("concepto", { length: 160 }).notNull(),
    // Si lo debe una aseguradora (metodo = seguro), cuál: es la cuenta por cobrar que se le factura.
    aseguradoraId: integer("aseguradora_id").references(() => aseguradoras.id),
    cajaId: integer("caja_id").references(() => cajas.id), // en qué sesión de caja entró el dinero
    facturaId: integer("factura_id").references(() => facturas.id), // factura a la aseguradora que lo incluye (Paso 8)
    monto: numeric("monto", { precision: 12, scale: 2 }).notNull(),
    metodo: metodoPago("metodo").notNull().default("efectivo"),
    estado: estadoPago("estado").notNull().default("pendiente"),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pagos_fecha_idx").on(t.fecha), index("pagos_sede_fecha_idx").on(t.sedeId, t.fecha)],
);

/* ───────────── Facturación a aseguradoras y honorarios (Paso 8) ───────────── */

export const estadoFactura = pgEnum("estado_factura", [
  "emitida", // generada, aún no entregada
  "radicada", // entregada a la EPS: empieza a correr el plazo de pago
  "pagada", // la EPS pagó (total o con glosa)
  "anulada",
]);

/**
 * Factura a una aseguradora: agrupa las partes que debe la EPS de un periodo.
 * Cada pago "seguro" pendiente se factura UNA sola vez (pagos.facturaId).
 */
export const facturas = pgTable(
  "facturas",
  {
    id: serial("id").primaryKey(),
    consecutivo: integer("consecutivo").notNull().unique(), // se muestra como FEV-000001
    aseguradoraId: integer("aseguradora_id")
      .notNull()
      .references(() => aseguradoras.id),
    periodoDesde: date("periodo_desde").notNull(),
    periodoHasta: date("periodo_hasta").notNull(),
    emitidaEn: timestamp("emitida_en", { withTimezone: true }).notNull().defaultNow(),
    emitidaPor: integer("emitida_por").references(() => usuarios.id),
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    estado: estadoFactura("estado").notNull().default("emitida"),
    radicadaEn: date("radicada_en"),
    numeroRadicado: varchar("numero_radicado", { length: 40 }),
    pagadaEn: date("pagada_en"),
    valorPagado: numeric("valor_pagado", { precision: 14, scale: 2 }),
    glosa: numeric("glosa", { precision: 14, scale: 2 }), // lo que la EPS objetó y no pagó
    observaciones: text("observaciones"),
  },
  (t) => [index("facturas_aseguradora_idx").on(t.aseguradoraId, t.emitidaEn)],
);

/**
 * Liquidación mensual de honorarios de un profesional. Es una foto: guarda base y porcentaje
 * del momento, así un cambio posterior del porcentaje no altera lo ya liquidado.
 */
export const honorarios = pgTable(
  "honorarios",
  {
    id: serial("id").primaryKey(),
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id),
    mes: varchar("mes", { length: 7 }).notNull(), // YYYY-MM
    atenciones: integer("atenciones").notNull(),
    base: numeric("base", { precision: 14, scale: 2 }).notNull(), // total facturado de sus atenciones
    porcentaje: integer("porcentaje").notNull(),
    monto: numeric("monto", { precision: 14, scale: 2 }).notNull(),
    liquidadoEn: timestamp("liquidado_en", { withTimezone: true }).notNull().defaultNow(),
    liquidadoPor: integer("liquidado_por").references(() => usuarios.id),
    egresoId: integer("egreso_id").references(() => egresos.id), // al pagar se registra el gasto
  },
  (t) => [uniqueIndex("honorarios_profesional_mes_idx").on(t.profesionalId, t.mes)],
);

export type Factura = typeof facturas.$inferSelect;

/* ───────────── Paquetes de sesiones (Paso 10) ───────────── */

/** Catálogo: "10 sesiones de fisioterapia", con precio cerrado y vigencia. */
export const packs = pgTable("packs", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 120 }).notNull().unique(),
  servicioId: integer("servicio_id")
    .notNull()
    .references(() => servicios.id),
  sesiones: integer("sesiones").notNull(),
  precio: numeric("precio", { precision: 12, scale: 2 }).notNull(),
  vigenciaDias: integer("vigencia_dias").notNull().default(90), // días para usar las sesiones
  activo: boolean("activo").notNull().default(true),
});

/**
 * Paquete comprado por un paciente. Guarda una foto de sesiones y precio: si el catálogo cambia,
 * lo ya vendido no cambia. Las sesiones usadas se cuentan con los turnos que lo referencian.
 */
export const packsVendidos = pgTable(
  "packs_vendidos",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    packId: integer("pack_id")
      .notNull()
      .references(() => packs.id),
    profesionalId: integer("profesional_id").references(() => profesionales.id), // terapeuta asignado (opcional)
    sesiones: integer("sesiones").notNull(),
    precio: numeric("precio", { precision: 12, scale: 2 }).notNull(),
    vendidoEn: timestamp("vendido_en", { withTimezone: true }).notNull().defaultNow(),
    venceEn: date("vence_en").notNull(),
    vendidoPor: integer("vendido_por").references(() => usuarios.id),
    pagoId: integer("pago_id").references(() => pagos.id),
    anulado: boolean("anulado").notNull().default(false),
  },
  (t) => [index("packs_vendidos_paciente_idx").on(t.pacienteId)],
);

/**
 * Autorizaciones del paciente (Ley 1581 de 2012, habeas data). Nunca se sobrescriben:
 * cada aceptación o retiro es una fila nueva con fecha, versión del texto, canal e IP.
 */
export const consentimientos = pgTable(
  "consentimientos",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 30 }).notNull(), // tratamiento_datos | recordatorios
    version: varchar("version", { length: 20 }).notNull(), // versión del texto que aceptó
    aceptado: boolean("aceptado").notNull(),
    canal: varchar("canal", { length: 12 }).notNull(), // portal | recepcion
    ip: varchar("ip", { length: 64 }),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("consentimientos_paciente_idx").on(t.pacienteId, t.tipo), index("consentimientos_ip_fecha_idx").on(t.ip, t.fecha)],
);

/**
 * Textos de consentimiento que la institución firma con sus pacientes. Al editar uno sube su versión;
 * los documentos ya firmados conservan el texto exacto que se firmó (ver consentimientosFirmados).
 */
export const plantillasConsentimiento = pgTable("plantillas_consentimiento", {
  id: serial("id").primaryKey(),
  tipo: varchar("tipo", { length: 20 }).notNull(), // datos | atencion | procedimiento
  nombre: varchar("nombre", { length: 120 }).notNull(),
  // Admite {{paciente}}, {{documento}}, {{clinica}}, {{procedimiento}} y {{fecha}}.
  texto: text("texto").notNull(),
  version: integer("version").notNull().default(1),
  activa: boolean("activa").notNull().default(true),
  actualizadaEn: timestamp("actualizada_en", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Consentimiento informado firmado en pantalla. Es un documento: guarda el texto firmado, quién firmó
 * (el paciente o su representante), la firma manuscrita y una huella SHA-256 de todo lo anterior.
 * La base no admite modificarlo.
 */
export const consentimientosFirmados = pgTable(
  "consentimientos_firmados",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    plantillaId: integer("plantilla_id").references(() => plantillasConsentimiento.id, { onDelete: "set null" }),
    tipo: varchar("tipo", { length: 20 }).notNull(),
    titulo: varchar("titulo", { length: 120 }).notNull(),
    version: integer("version").notNull(),
    texto: text("texto").notNull(), // copia exacta de lo que se firmó
    procedimiento: varchar("procedimiento", { length: 200 }),
    decision: varchar("decision", { length: 10 }).notNull(), // acepta | rechaza (disentimiento)
    firmanteNombre: varchar("firmante_nombre", { length: 120 }).notNull(),
    firmanteDocumento: varchar("firmante_documento", { length: 30 }).notNull(),
    firmanteRelacion: varchar("firmante_relacion", { length: 20 }).notNull(), // paciente | representante
    parentesco: varchar("parentesco", { length: 60 }),
    firma: text("firma").notNull(), // imagen PNG en data URL
    registradoPor: integer("registrado_por").references(() => usuarios.id),
    profesionalId: integer("profesional_id").references(() => profesionales.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    ip: varchar("ip", { length: 64 }),
    huella: varchar("huella", { length: 64 }).notNull(),
  },
  (t) => [index("consent_firmados_paciente_idx").on(t.pacienteId, t.fecha)],
);

/**
 * Revocatoria de un consentimiento (el paciente puede retirarlo cuando quiera). No se toca el documento
 * firmado: se anexa este registro, también inmodificable, con quién la recibió y cuándo.
 */
export const consentimientoRevocatorias = pgTable("consentimiento_revocatorias", {
  id: serial("id").primaryKey(),
  consentimientoId: integer("consentimiento_id")
    .notNull()
    .unique()
    .references(() => consentimientosFirmados.id),
  solicitante: varchar("solicitante", { length: 120 }).notNull(), // paciente o representante que la pide
  motivo: text("motivo"),
  registradoPor: integer("registrado_por").references(() => usuarios.id),
  fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Fotos clínicas (antes / después) de un paciente, tomadas con la cámara del sistema. Sólo se guardan con un
 * consentimiento fotográfico firmado y aceptado. Son evidencia: no se modifican ni se borran, y cada una lleva
 * una huella SHA-256 de la imagen, el paciente y la fecha.
 */
export const fotosPaciente = pgTable(
  "fotos_paciente",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 10 }).notNull(), // antes | despues | otra
    zona: varchar("zona", { length: 120 }), // zona o tratamiento, ej. "Rostro · bioestimulación"
    nota: text("nota"),
    mime: varchar("mime", { length: 30 }).notNull(),
    datos: text("datos").notNull(), // imagen en base64
    miniatura: text("miniatura").notNull(), // versión pequeña en base64 para la galería
    bytes: integer("bytes").notNull(),
    consentimientoId: integer("consentimiento_id").references(() => consentimientosFirmados.id),
    tomadaPor: integer("tomada_por").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    ip: varchar("ip", { length: 64 }),
    huella: varchar("huella", { length: 64 }).notNull(),
  },
  (t) => [index("fotos_paciente_idx").on(t.pacienteId, t.fecha)],
);

/** Conversación de WhatsApp con un número. Una por teléfono; la asesora que la toma queda como responsable. */
export const waConversaciones = pgTable(
  "wa_conversaciones",
  {
    id: serial("id").primaryKey(),
    telefono: varchar("telefono", { length: 20 }).notNull().unique(), // sólo dígitos con indicativo, ej. 573001234567
    nombre: varchar("nombre", { length: 120 }), // nombre del perfil de WhatsApp
    pacienteId: integer("paciente_id").references(() => pacientes.id, { onDelete: "set null" }),
    asesoraId: integer("asesora_id").references(() => usuarios.id),
    estado: varchar("estado", { length: 10 }).notNull().default("abierta"), // abierta | cerrada
    noLeidos: integer("no_leidos").notNull().default(0),
    ultimoMensajeEn: timestamp("ultimo_mensaje_en", { withTimezone: true }).notNull().defaultNow(),
    ultimoTexto: varchar("ultimo_texto", { length: 160 }),
  },
  (t) => [index("wa_conv_estado_idx").on(t.estado, t.ultimoMensajeEn)],
);

/**
 * Cada mensaje queda registrado con quién lo envió (paciente, asesora o respuesta automática).
 * No se puede borrar ni cambiar el texto: es la evidencia con la que el administrador revisa a las asesoras.
 */
export const waMensajes = pgTable(
  "wa_mensajes",
  {
    id: serial("id").primaryKey(),
    conversacionId: integer("conversacion_id")
      .notNull()
      .references(() => waConversaciones.id, { onDelete: "cascade" }),
    direccion: varchar("direccion", { length: 8 }).notNull(), // entrante | saliente
    origen: varchar("origen", { length: 10 }).notNull(), // paciente | asesora | bot
    usuarioId: integer("usuario_id").references(() => usuarios.id), // asesora que escribió
    texto: text("texto").notNull(),
    waId: varchar("wa_id", { length: 100 }).unique(), // id del mensaje en WhatsApp (evita duplicados)
    estado: varchar("estado", { length: 12 }).notNull().default("enviado"), // simulado | enviado | entregado | leido | fallido
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wa_msj_conv_idx").on(t.conversacionId, t.fecha)],
);

/** Respuestas automáticas: si el mensaje contiene alguna palabra clave, se contesta con el texto. */
export const waReglas = pgTable("wa_reglas", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 80 }).notNull(),
  palabras: text("palabras").notNull(), // separadas por coma
  respuesta: text("respuesta").notNull(),
  activa: boolean("activa").notNull().default(true),
});

export const estadoRecordatorio = pgEnum("estado_recordatorio", ["pendiente", "enviado", "fallido", "cancelado"]);

/** Cola de mensajes: se programan al dar el turno y un proceso periódico los envía. */
export const recordatorios = pgTable(
  "recordatorios",
  {
    id: serial("id").primaryKey(),
    turnoId: integer("turno_id")
      .notNull()
      .references(() => turnos.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 20 }).notNull(), // confirmacion | recordatorio_24h
    canal: canalRecordatorio("canal").notNull(),
    destino: varchar("destino", { length: 160 }).notNull(), // correo o celular al momento de programar
    programadoPara: timestamp("programado_para", { withTimezone: true }).notNull(),
    estado: estadoRecordatorio("estado").notNull().default("pendiente"),
    intentos: integer("intentos").notNull().default(0),
    enviadoEn: timestamp("enviado_en", { withTimezone: true }),
    mensaje: text("mensaje"), // el texto tal como se envió
    error: text("error"),
  },
  (t) => [index("recordatorios_pendientes_idx").on(t.estado, t.programadoPara), uniqueIndex("recordatorios_turno_tipo_idx").on(t.turnoId, t.tipo)],
);

/* ───────────── Usuarios y sesiones (Paso 2: autenticación) ───────────── */

export const rolUsuario = pgEnum("rol_usuario", ["admin", "medico", "recepcion", "contador"]);

export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 120 }).notNull(),
  usuario: varchar("usuario", { length: 40 }).notNull().unique(), // nombre de ingreso, en minúsculas
  email: varchar("email", { length: 160 }).unique(), // opcional: cada uno lo configura en "Editar perfil"
  passwordHash: text("password_hash").notNull(), // scrypt$sal$hash — nunca la contraseña
  rol: rolUsuario("rol").notNull(),
  // Un usuario médico está ligado a su ficha de profesional: así firma sus consultas.
  profesionalId: integer("profesional_id").references(() => profesionales.id),
  activo: boolean("activo").notNull().default(true),
  ultimoAcceso: timestamp("ultimo_acceso", { withTimezone: true }),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const sesiones = pgTable(
  "sesiones",
  {
    // SHA-256 del token de la cookie: si alguien roba la base, no puede usar las sesiones.
    id: varchar("id", { length: 64 }).primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    expiraEn: timestamp("expira_en", { withTimezone: true }).notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sesiones_usuario_idx").on(t.usuarioId)],
);

/* ───────────── Asignaciones a sedes ───────────── */

/** En qué sedes atiende cada profesional (uno puede atender en varias). */
export const profesionalSedes = pgTable(
  "profesional_sedes",
  {
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id, { onDelete: "cascade" }),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.profesionalId, t.sedeId] })],
);

/** A qué sedes puede entrar cada usuario. El administrador ve todas sin necesidad de asignación. */
export const usuarioSedes = pgTable(
  "usuario_sedes",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.sedeId] })],
);

/* ───────────── Disponibilidad (Paso 4) ───────────── */

/**
 * Horario de atención: un bloque semanal de un profesional en una sede.
 * Ej.: Dra. Salem, Sede Centro, lunes 08:00–12:00. Un mismo día puede tener varios bloques.
 */
export const horarios = pgTable(
  "horarios",
  {
    id: serial("id").primaryKey(),
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id, { onDelete: "cascade" }),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id, { onDelete: "cascade" }),
    diaSemana: integer("dia_semana").notNull(), // 0 = domingo … 6 = sábado
    horaInicio: varchar("hora_inicio", { length: 5 }).notNull(), // "HH:MM" hora local
    horaFin: varchar("hora_fin", { length: 5 }).notNull(),
  },
  (t) => [index("horarios_profesional_dia_idx").on(t.profesionalId, t.diaSemana)],
);

export const tipoBloqueo = pgEnum("tipo_bloqueo", [
  "feriado", // toda la organización
  "cierre_sede", // una sede cerrada (obras, inventario…)
  "licencia", // un profesional ausente (vacaciones, incapacidad, congreso)
]);

/** Días en que no se dan turnos. Rango de fechas inclusivo. */
export const bloqueos = pgTable(
  "bloqueos",
  {
    id: serial("id").primaryKey(),
    tipo: tipoBloqueo("tipo").notNull(),
    desde: date("desde").notNull(),
    hasta: date("hasta").notNull(),
    sedeId: integer("sede_id").references(() => sedes.id, { onDelete: "cascade" }), // sólo cierre_sede
    profesionalId: integer("profesional_id").references(() => profesionales.id, { onDelete: "cascade" }), // sólo licencia
    motivo: varchar("motivo", { length: 160 }).notNull(),
  },
  (t) => [index("bloqueos_rango_idx").on(t.desde, t.hasta)],
);

/* ───────────── Seguridad de la historia clínica (Paso 7) ───────────── */

/**
 * Enmienda: corrección o agregado a una consulta ya firmada. La consulta original no cambia;
 * la enmienda queda al lado, con fecha, autor y motivo.
 */
export const enmiendas = pgTable(
  "enmiendas",
  {
    id: serial("id").primaryKey(),
    consultaId: integer("consulta_id")
      .notNull()
      .references(() => consultas.id, { onDelete: "cascade" }),
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    motivo: varchar("motivo", { length: 200 }).notNull(),
    texto: text("texto").notNull(),
  },
  (t) => [index("enmiendas_consulta_idx").on(t.consultaId)],
);

/** "Romper el vidrio": acceso temporal a la HC de un paciente que no es propio, con motivo. */
export const accesosEmergencia = pgTable(
  "accesos_emergencia",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 40 }).notNull(),
    motivo: text("motivo").notNull(),
    desde: timestamp("desde", { withTimezone: true }).notNull().defaultNow(),
    hasta: timestamp("hasta", { withTimezone: true }).notNull(),
  },
  (t) => [index("accesos_usuario_paciente_idx").on(t.usuarioId, t.pacienteId, t.hasta)],
);

export const accionAuditoria = pgEnum("accion_auditoria", [
  "inicio_sesion",
  "inicio_fallido",
  "ver_hc", // abrió la historia clínica de un paciente
  "crear_consulta",
  "enmienda",
  "acceso_emergencia",
  "acceso_denegado", // intentó abrir una HC sin permiso
  "exportar", // descargó un reporte o RIPS con datos de pacientes (Paso 8)
  "registro_dermato", // registró o consultó lesiones, seguimientos o biopsias
]);

/**
 * Registro de auditoría. Inamovible: un trigger de la base rechaza UPDATE y DELETE,
 * así ni siquiera un error del sistema puede borrar rastros. Sin claves foráneas a propósito:
 * el registro sobrevive aunque se borre el paciente o el usuario.
 */
export const auditoria = pgTable(
  "auditoria",
  {
    id: serial("id").primaryKey(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    usuarioId: integer("usuario_id"),
    usuario: varchar("usuario", { length: 120 }).notNull(), // nombre/usuario en ese momento
    rol: varchar("rol", { length: 20 }),
    accion: accionAuditoria("accion").notNull(),
    pacienteId: integer("paciente_id"),
    consultaId: integer("consulta_id"),
    detalle: text("detalle"),
    ip: varchar("ip", { length: 64 }),
  },
  (t) => [index("auditoria_fecha_idx").on(t.fecha), index("auditoria_paciente_idx").on(t.pacienteId, t.fecha)],
);

export type Horario = typeof horarios.$inferSelect;
export type Caja = typeof cajas.$inferSelect;
export type Egreso = typeof egresos.$inferSelect;
export type Aseguradora = typeof aseguradoras.$inferSelect;
export type Plan = typeof planes.$inferSelect;
export type Servicio = typeof servicios.$inferSelect;
export type Tarifa = typeof tarifas.$inferSelect;
export type Bloqueo = typeof bloqueos.$inferSelect;
export type Sede = typeof sedes.$inferSelect;
export type Usuario = typeof usuarios.$inferSelect;
export type Paciente = typeof pacientes.$inferSelect;
export type Profesional = typeof profesionales.$inferSelect;
export type Turno = typeof turnos.$inferSelect;
export type Consulta = typeof consultas.$inferSelect;
export type Pago = typeof pagos.$inferSelect;
export type EstadoTurno = (typeof estadoTurno.enumValues)[number];

/* ───────────── Presupuestos ───────────── */

export const presupuestos = pgTable(
  "presupuestos",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    profesionalId: integer("profesional_id").references(() => profesionales.id),
    titulo: varchar("titulo", { length: 120 }).notNull(),
    // borrador → enviado → aceptado | rechazado | anulado
    estado: varchar("estado", { length: 10 }).notNull().default("borrador"),
    descuento: numeric("descuento", { precision: 12, scale: 2 }).notNull().default("0"),
    notas: text("notas"),
    venceEn: date("vence_en"),
    creadoPor: integer("creado_por").references(() => usuarios.id),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    aceptadoEn: timestamp("aceptado_en", { withTimezone: true }),
  },
  (t) => [index("presupuestos_paciente_idx").on(t.pacienteId, t.creadoEn)],
);

export const presupuestoItems = pgTable(
  "presupuesto_items",
  {
    id: serial("id").primaryKey(),
    presupuestoId: integer("presupuesto_id")
      .notNull()
      .references(() => presupuestos.id, { onDelete: "cascade" }),
    descripcion: varchar("descripcion", { length: 200 }).notNull(),
    cantidad: integer("cantidad").notNull().default(1),
    precioUnitario: numeric("precio_unitario", { precision: 12, scale: 2 }).notNull(),
    servicioId: integer("servicio_id").references(() => servicios.id),
  },
  (t) => [index("presupuesto_items_idx").on(t.presupuestoId)],
);

/** Pagos recibidos contra un presupuesto aceptado (cada abono es un pago normal de la caja). */
export const presupuestoAbonos = pgTable(
  "presupuesto_abonos",
  {
    id: serial("id").primaryKey(),
    presupuestoId: integer("presupuesto_id")
      .notNull()
      .references(() => presupuestos.id, { onDelete: "cascade" }),
    pagoId: integer("pago_id")
      .notNull()
      .references(() => pagos.id),
  },
  (t) => [index("presupuesto_abonos_idx").on(t.presupuestoId)],
);

/* ───────────── Inventario y venta de productos (separado de los datos del paciente) ───────────── */

export const productos = pgTable("productos", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 140 }).notNull().unique(),
  codigo: varchar("codigo", { length: 30 }),
  tipo: varchar("tipo", { length: 10 }).notNull().default("venta"), // venta (cosmecéuticos) | insumo (se consume en procedimientos)
  precio: numeric("precio", { precision: 12, scale: 2 }).notNull().default("0"),
  costo: numeric("costo", { precision: 12, scale: 2 }).notNull().default("0"),
  exentoIva: boolean("exento_iva").notNull().default(true),
  stockMinimo: integer("stock_minimo").notNull().default(0),
  foto: text("foto"), // miniatura JPEG como data URL, reducida en el navegador antes de enviarse
  activo: boolean("activo").notNull().default(true),
});

export const ventasProductos = pgTable(
  "ventas_productos",
  {
    id: serial("id").primaryKey(),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    metodo: metodoPago("metodo").notNull().default("efectivo"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    cliente: varchar("cliente", { length: 120 }), // texto libre: no se enlaza a la historia clínica
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    cajaId: integer("caja_id").references(() => cajas.id),
    anulada: boolean("anulada").notNull().default(false),
  },
  (t) => [index("ventas_productos_fecha_idx").on(t.sedeId, t.fecha)],
);

export const movimientosInventario = pgTable(
  "movimientos_inventario",
  {
    id: serial("id").primaryKey(),
    productoId: integer("producto_id")
      .notNull()
      .references(() => productos.id),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    tipo: varchar("tipo", { length: 10 }).notNull(), // entrada | salida | venta | ajuste
    cantidad: integer("cantidad").notNull(), // con signo: entradas +, salidas y ventas −
    precioUnitario: numeric("precio_unitario", { precision: 12, scale: 2 }), // venta: precio; entrada: costo
    lote: varchar("lote", { length: 40 }),
    venceEn: date("vence_en"),
    nota: varchar("nota", { length: 200 }),
    ventaId: integer("venta_id").references(() => ventasProductos.id),
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mov_inv_producto_idx").on(t.productoId, t.sedeId), index("mov_inv_fecha_idx").on(t.fecha)],
);

/* ───────────── Encuestas de satisfacción ───────────── */

export const encuestas = pgTable(
  "encuestas",
  {
    id: serial("id").primaryKey(),
    turnoId: integer("turno_id")
      .notNull()
      .references(() => turnos.id, { onDelete: "cascade" })
      .unique(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    profesionalId: integer("profesional_id").references(() => profesionales.id),
    token: varchar("token", { length: 32 }).notNull().unique(), // enlace secreto que recibe el paciente
    puntaje: integer("puntaje"), // 1 a 5
    recomendaria: integer("recomendaria"), // 0 a 10 (NPS)
    comentario: text("comentario"),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    respondidaEn: timestamp("respondida_en", { withTimezone: true }),
  },
  (t) => [index("encuestas_respondida_idx").on(t.respondidaEn)],
);

/* ───────────── Dermatología: lesiones, seguimiento y biopsias ───────────── */

export const lesiones = pgTable(
  "lesiones",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    zona: varchar("zona", { length: 30 }).notNull(), // clave del mapa corporal
    tipo: varchar("tipo", { length: 20 }).notNull(), // mácula, pápula, placa, nódulo, úlcera, tumor, otra
    descripcion: text("descripcion").notNull(),
    presuntivo: varchar("presuntivo", { length: 160 }),
    estado: varchar("estado", { length: 12 }).notNull().default("vigilancia"), // vigilancia | tratada | resuelta
    creadaPor: integer("creada_por").references(() => usuarios.id),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lesiones_paciente_idx").on(t.pacienteId)],
);

/** Controles de una lesión (tamaño, dermatoscopia, foto). Sólo se agregan: no se editan. */
export const lesionSeguimientos = pgTable(
  "lesion_seguimientos",
  {
    id: serial("id").primaryKey(),
    lesionId: integer("lesion_id")
      .notNull()
      .references(() => lesiones.id, { onDelete: "cascade" }),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    tamanoMm: numeric("tamano_mm", { precision: 6, scale: 1 }),
    nota: text("nota").notNull(),
    fotoId: integer("foto_id").references(() => fotosPaciente.id),
    registradoPor: integer("registrado_por").references(() => usuarios.id),
  },
  (t) => [index("lesion_seg_idx").on(t.lesionId, t.fecha)],
);

export const biopsias = pgTable(
  "biopsias",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    lesionId: integer("lesion_id").references(() => lesiones.id),
    tecnica: varchar("tecnica", { length: 20 }).notNull(), // punch | afeitado | escision | incisional
    sitio: varchar("sitio", { length: 120 }).notNull(),
    laboratorio: varchar("laboratorio", { length: 120 }),
    estado: varchar("estado", { length: 10 }).notNull().default("pendiente"), // pendiente | recibida
    resultado: text("resultado"),
    tomadaEn: timestamp("tomada_en", { withTimezone: true }).notNull().defaultNow(),
    resultadoEn: timestamp("resultado_en", { withTimezone: true }),
    tomadaPor: integer("tomada_por").references(() => usuarios.id),
  },
  (t) => [index("biopsias_paciente_idx").on(t.pacienteId, t.estado)],
);

/** Cada llamada al proveedor de IA: quién, para qué paciente, cuánto se consumió y cuánto costó (aprox.). */
export const iaUso = pgTable(
  "ia_uso",
  {
    id: serial("id").primaryKey(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    usuarioId: integer("usuario_id"),
    pacienteId: integer("paciente_id"),
    tipo: varchar("tipo", { length: 20 }).notNull(), // dictado | resumen
    modelo: varchar("modelo", { length: 60 }).notNull(),
    tokensEntrada: integer("tokens_entrada").notNull().default(0),
    tokensSalida: integer("tokens_salida").notNull().default(0),
    segundos: integer("segundos").notNull().default(0),
    costoUsd: doublePrecision("costo_usd").notNull().default(0),
  },
  (t) => [index("ia_uso_fecha_idx").on(t.fecha)],
);

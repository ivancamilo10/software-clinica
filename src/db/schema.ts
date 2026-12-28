import {
  doublePrecision,
  boolean,
  date,
  index,
  integer,
  jsonb,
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
  "en_atencion", // está dentro del consultorio
  "reprogramado", // se movió: la cita nueva apunta a ésta con reprogramado_de
]);

export const metodoPago = pgEnum("metodo_pago", [
  "efectivo",
  "tarjeta",
  "transferencia",
  "seguro", // lo paga la EPS / obra social / prepagada
  "saldo", // sale del saldo a favor: ese dinero ya se contó como ingreso cuando entró (anticipo o tarjeta de regalo)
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
  duracion: integer("duracion"), // minutos; null = la duración de turno del profesional
  // Consentimiento que exige el procedimiento: se avisa y se envía antes de la cita.
  plantillaConsentimientoId: integer("plantilla_consentimiento_id").references((): AnyPgColumn => plantillasConsentimiento.id, { onDelete: "set null" }),
  ivaPorcentaje: integer("iva_porcentaje").notNull().default(0), // salud: excluido (0). Estética: suele ser 19
  preparacion: text("preparacion"), // indicaciones antes de la cita
  indicaciones: text("indicaciones"), // cuidados después: se envían por WhatsApp
  seguimientoDias: varchar("seguimiento_dias", { length: 40 }), // "1, 7, 30" después de la cita; null = automático si pide consentimiento; vacío = sin seguimiento
  volverDias: integer("volver_dias"), // a los cuántos días invitarlo a volver; null = no se le escribe
  agendableWhatsapp: boolean("agendable_whatsapp").notNull().default(true),
  precioPublico: boolean("precio_publico").notNull().default(false), // el asistente sólo informa precios autorizados
});

/** Consultorios y salas de procedimiento de una sede. Una sala no puede tener dos citas a la vez. */
export const salas = pgTable(
  "salas",
  {
    id: serial("id").primaryKey(),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    nombre: varchar("nombre", { length: 80 }).notNull(),
    descripcion: varchar("descripcion", { length: 200 }),
    activa: boolean("activa").notNull().default(true),
  },
  (t) => [uniqueIndex("salas_sede_nombre_idx").on(t.sedeId, t.nombre)],
);

/** Salas donde se puede hacer un servicio. Sin filas = cualquier sala. */
export const servicioSalas = pgTable(
  "servicio_salas",
  {
    servicioId: integer("servicio_id")
      .notNull()
      .references(() => servicios.id, { onDelete: "cascade" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => salas.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.servicioId, t.salaId] })],
);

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
  registro: varchar("registro", { length: 40 }), // registro médico / tarjeta profesional: obligatorio para firmar
  firma: text("firma"), // firma manuscrita digitalizada (PNG en data URL); se copia a cada consulta firmada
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
    resideColombia: boolean("reside_colombia"),
    numeroHijos: integer("numero_hijos"),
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
    telefonoWhatsapp: varchar("telefono_whatsapp", { length: 30 }), // si es distinto del teléfono de contacto
    municipio: varchar("municipio", { length: 80 }),
    municipioCodigo: varchar("municipio_codigo", { length: 5 }), // código DANE (Barranquilla = 08001)
    ocupacion: varchar("ocupacion", { length: 80 }),
    fototipo: integer("fototipo"), // escala de Fitzpatrick, 1 a 6: define energía de láser y fotoprotección
    estadoCivil: varchar("estado_civil", { length: 20 }),
    regimen: varchar("regimen", { length: 30 }), // tipo de vinculación al sistema de salud (Res. 1995/1999 art. 9 y RIPS)
    zona: varchar("zona", { length: 10 }), // urbana | rural
    identidadGenero: varchar("identidad_genero", { length: 30 }), // sólo si la persona la informa
    etnia: varchar("etnia", { length: 30 }),
    discapacidad: varchar("discapacidad", { length: 30 }),
    emergenciaNombre: varchar("emergencia_nombre", { length: 120 }),
    emergenciaTelefono: varchar("emergencia_telefono", { length: 30 }),
    emergenciaParentesco: varchar("emergencia_parentesco", { length: 40 }),
    // Conservación de la historia: las llena un trigger con cada consulta (última atención + 20 años).
    ultimaAtencion: date("ultima_atencion"),
    fechaRetencionMinima: date("fecha_retencion_minima"),
    archivadoEn: timestamp("archivado_en", { withTimezone: true }), // archivo pasivo: no se borra nada
    // Historia de práctica: se puede editar y borrar completa. Se decide al crearla; la base no deja cambiarlo después.
    esPrueba: boolean("es_prueba").notNull().default(false),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pacientes_apellidos_idx").on(t.apellidos)],
);

/* ───────────── Ficha de tratamiento con aparatología ───────────── */

export const fichasAparatologia = pgTable("fichas_aparatologia", {
  pacienteId: integer("paciente_id")
    .primaryKey()
    .references(() => pacientes.id, { onDelete: "cascade" }),
  datos: jsonb("datos").$type<Record<string, string>>().notNull(),
  actualizadoPor: integer("actualizado_por").references(() => usuarios.id, { onDelete: "set null" }),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/* ───────────── Ficha nutricional ───────────── */

export const fichasNutricion = pgTable("fichas_nutricion", {
  pacienteId: integer("paciente_id")
    .primaryKey()
    .references(() => pacientes.id, { onDelete: "cascade" }),
  datos: jsonb("datos").$type<Record<string, string | string[]>>().notNull(),
  actualizadoPor: integer("actualizado_por").references(() => usuarios.id, { onDelete: "set null" }),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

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
    origen: varchar("origen", { length: 12 }).notNull().default("recepcion"), // recepcion | portal | whatsapp
    salaId: integer("sala_id").references(() => salas.id),
    reprogramadoDe: integer("reprogramado_de").references((): AnyPgColumn => turnos.id, { onDelete: "set null" }),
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
    index("turnos_sala_inicio_idx").on(t.salaId, t.inicio),
    index("turnos_estado_inicio_idx").on(t.estado, t.inicio),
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
    enfermedadActual: text("enfermedad_actual"),
    evolucion: text("evolucion"),
    acompanante: varchar("acompanante", { length: 160 }), // quién acompañó al paciente: nombre, parentesco y teléfono
    iaAsistida: boolean("ia_asistida"), // true: usó un borrador de IA que el profesional revisó. null = no aplica
    // Copia del autor al firmar (la llena el trigger): si luego cambia su ficha, lo firmado no cambia.
    autorNombre: varchar("autor_nombre", { length: 120 }),
    autorRegistro: varchar("autor_registro", { length: 40 }),
    autorFirma: text("autor_firma"),
    autorUsuarioId: integer("autor_usuario_id"),
    // Firma (Paso 7): las llena un trigger de la base al insertar. La huella es el SHA-256 del
    // contenido; si alguien cambia la consulta por fuera del sistema, deja de coincidir.
    firmadaEn: timestamp("firmada_en", { withTimezone: true }),
    huella: varchar("huella", { length: 64 }),
  },
  (t) => [index("consultas_paciente_fecha_idx").on(t.pacienteId, t.fecha), index("consultas_turno_idx").on(t.turnoId), index("consultas_fecha_idx").on(t.fecha)],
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
    turnoId: integer("turno_id").references(() => turnos.id),
    servicioId: integer("servicio_id").references(() => servicios.id),
    medio: varchar("medio", { length: 10 }).notNull().default("pantalla"), // pantalla | enlace
    agente: varchar("agente", { length: 300 }), // navegador desde el que se firmó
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
 * Qué zonas muestra el anexo fotográfico (antes y después) de un consentimiento. El documento firmado no cambia:
 * las fotos se buscan por zona al abrirlo, así la de «después» aparece sola cuando se toma.
 */
export const consentimientoZonas = pgTable("consentimiento_zonas", {
  consentimientoId: integer("consentimiento_id")
    .primaryKey()
    .references(() => consentimientosFirmados.id),
  zonas: text("zonas").array().notNull(), // clave de zona en minúsculas
  elegidasPor: integer("elegidas_por").references(() => usuarios.id),
  fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
});

/** Enlace seguro de firma que recibe el paciente por WhatsApp. El token es la autorización: vence y se usa una vez. */
export const solicitudesConsentimiento = pgTable(
  "solicitudes_consentimiento",
  {
    id: serial("id").primaryKey(),
    token: varchar("token", { length: 64 }).notNull().unique(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    turnoId: integer("turno_id").references(() => turnos.id, { onDelete: "set null" }),
    servicioId: integer("servicio_id").references(() => servicios.id),
    profesionalId: integer("profesional_id").references(() => profesionales.id),
    plantillaId: integer("plantilla_id")
      .notNull()
      .references(() => plantillasConsentimiento.id),
    procedimiento: varchar("procedimiento", { length: 200 }),
    estado: varchar("estado", { length: 10 }).notNull().default("pendiente"), // pendiente | firmado | anulado
    venceEn: timestamp("vence_en", { withTimezone: true }).notNull(),
    enviadoEn: timestamp("enviado_en", { withTimezone: true }),
    consentimientoId: integer("consentimiento_id").references(() => consentimientosFirmados.id),
    creadoPor: integer("creado_por").references(() => usuarios.id),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("solicitudes_cons_paciente_idx").on(t.pacienteId, t.estado), index("solicitudes_cons_turno_idx").on(t.turnoId)],
);

/**
 * PDF y XML generados o recibidos. Son inalterables (la base rechaza cambios y borrados) y sólo se sirven por
 * rutas autenticadas. `contenido` guarda el archivo en base64; con ALMACEN=disco va en un archivo y aquí queda la ruta.
 */
export const documentos = pgTable(
  "documentos",
  {
    id: serial("id").primaryKey(),
    tipo: varchar("tipo", { length: 20 }).notNull(), // consentimiento | factura_pdf | factura_xml | indicaciones | historia | adjunto_chat | pasaporte
    pacienteId: integer("paciente_id").references(() => pacientes.id),
    referenciaId: integer("referencia_id"), // id del consentimiento, factura o consulta
    nombre: varchar("nombre", { length: 160 }).notNull(),
    mime: varchar("mime", { length: 60 }).notNull(),
    contenido: text("contenido"),
    ruta: varchar("ruta", { length: 300 }),
    bytes: integer("bytes").notNull(),
    huella: varchar("huella", { length: 64 }).notNull(),
    creadoPor: integer("creado_por").references(() => usuarios.id),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("documentos_ref_idx").on(t.tipo, t.referenciaId), index("documentos_paciente_idx").on(t.pacienteId)],
);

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
    ocupadaHasta: timestamp("ocupada_hasta", { withTimezone: true }), // el asistente está contestando un mensaje
    nombre: varchar("nombre", { length: 120 }), // nombre del perfil de WhatsApp
    pacienteId: integer("paciente_id").references(() => pacientes.id, { onDelete: "set null" }),
    asesoraId: integer("asesora_id").references(() => usuarios.id),
    estado: varchar("estado", { length: 10 }).notNull().default("abierta"), // abierta | cerrada
    noLeidos: integer("no_leidos").notNull().default(0),
    ultimoMensajeEn: timestamp("ultimo_mensaje_en", { withTimezone: true }).notNull().defaultNow(),
    ultimoTexto: varchar("ultimo_texto", { length: 160 }),
    // Quién contesta: bot | espera (pidió una persona) | humano (la atiende una asesora; el bot calla)
    modo: varchar("modo", { length: 10 }).notNull().default("bot"),
    contexto: text("contexto"), // JSON con el paso de la conversación guiada (agendar, reprogramar, anamnesis)
    prioridad: varchar("prioridad", { length: 10 }).notNull().default("normal"), // normal | alta | urgente
    motivoEscalamiento: varchar("motivo_escalamiento", { length: 200 }),
    resumenEscalamiento: text("resumen_escalamiento"), // lo que lee la asesora antes de contestar
    escaladaEn: timestamp("escalada_en", { withTimezone: true }),
    simulada: boolean("simulada").notNull().default(false), // creada en el simulador interno
    inicioEn: timestamp("inicio_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wa_conv_estado_idx").on(t.estado, t.ultimoMensajeEn), index("wa_conv_modo_idx").on(t.modo, t.ultimoMensajeEn), index("wa_conv_paciente_idx").on(t.pacienteId)],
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
    estado: varchar("estado", { length: 12 }).notNull().default("enviado"), // recibido | simulado | enviado | entregado | leido | fallido
    documentoId: integer("documento_id").references(() => documentos.id), // PDF adjunto
    transcripcion: text("transcripcion"), // lo que dice la nota de voz; el mensaje original no se modifica
    intencion: varchar("intencion", { length: 20 }), // lo que entendió el asistente
    error: varchar("error", { length: 300 }),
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
  // Base de conocimiento: el asistente sólo contesta con respuestas escritas y validadas por la consulta.
  categoria: varchar("categoria", { length: 20 }).notNull().default("general"), // general | horarios | ubicacion | preparacion | precios | politicas
  validadaPor: integer("validada_por").references(() => usuarios.id),
  validadaEn: timestamp("validada_en", { withTimezone: true }),
});

/** Hitos de cada conversación: alimentan el embudo y los tiempos de atención. */
export const waEventos = pgTable(
  "wa_eventos",
  {
    id: serial("id").primaryKey(),
    conversacionId: integer("conversacion_id")
      .notNull()
      .references(() => waConversaciones.id, { onDelete: "cascade" }),
    // inicio | intencion_cita | cita_agendada | cita_confirmada | cita_reprogramada | cita_cancelada | escalada | tomada | devuelta | cerrada
    tipo: varchar("tipo", { length: 20 }).notNull(),
    turnoId: integer("turno_id").references(() => turnos.id, { onDelete: "set null" }),
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    detalle: varchar("detalle", { length: 300 }),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wa_eventos_conv_idx").on(t.conversacionId, t.fecha), index("wa_eventos_tipo_idx").on(t.tipo, t.fecha)],
);

/** Cuestionario previo a la cita que el paciente contesta por WhatsApp. Es un borrador: el médico lo revisa. */
export const anamnesisPrevias = pgTable(
  "anamnesis_previas",
  {
    id: serial("id").primaryKey(),
    turnoId: integer("turno_id")
      .notNull()
      .unique()
      .references(() => turnos.id, { onDelete: "cascade" }),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    conversacionId: integer("conversacion_id").references(() => waConversaciones.id, { onDelete: "set null" }),
    estado: varchar("estado", { length: 10 }).notNull().default("enviada"), // enviada | en_curso | completa | omitida
    respuestas: text("respuestas").notNull().default("{}"), // JSON clave → respuesta literal del paciente
    enviadaEn: timestamp("enviada_en", { withTimezone: true }).notNull().defaultNow(),
    completadaEn: timestamp("completada_en", { withTimezone: true }),
  },
  (t) => [index("anamnesis_paciente_idx").on(t.pacienteId)],
);

/** Cola de envíos a terceros (WhatsApp, Factus) con reintentos. `clave` impide encolar dos veces lo mismo. */
export const colaEnvios = pgTable(
  "cola_envios",
  {
    id: serial("id").primaryKey(),
    tipo: varchar("tipo", { length: 20 }).notNull(), // wa_texto | wa_documento | factus
    clave: varchar("clave", { length: 120 }).notNull().unique(),
    payload: text("payload").notNull(),
    estado: varchar("estado", { length: 10 }).notNull().default("pendiente"), // pendiente | hecho | fallido
    intentos: integer("intentos").notNull().default(0),
    proximoIntento: timestamp("proximo_intento", { withTimezone: true }).notNull().defaultNow(),
    error: text("error"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    hechoEn: timestamp("hecho_en", { withTimezone: true }),
  },
  (t) => [index("cola_pendientes_idx").on(t.estado, t.proximoIntento)],
);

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
    simulado: boolean("simulado").notNull().default(false), // se procesó en modo sandbox: no llegó al paciente
  },
  (t) => [index("recordatorios_pendientes_idx").on(t.estado, t.programadoPara), uniqueIndex("recordatorios_turno_tipo_idx").on(t.turnoId, t.tipo)],
);

/* ───────────── Usuarios y sesiones (Paso 2: autenticación) ───────────── */

export const rolUsuario = pgEnum("rol_usuario", ["admin", "medico", "recepcion", "contador", "auditor"]);

export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 120 }).notNull(),
  usuario: varchar("usuario", { length: 40 }).notNull().unique(), // nombre de ingreso, en minúsculas
  email: varchar("email", { length: 160 }).unique(), // opcional: cada uno lo configura en "Editar perfil"
  fotoPerfil: text("foto_perfil"),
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
  "sala", // una sala fuera de servicio (mantenimiento, equipo en reparación)
]);

/** Días u horas en que no se dan turnos. Rango de fechas inclusivo; con horas, sólo esa franja de cada día. */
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
    salaId: integer("sala_id").references(() => salas.id, { onDelete: "cascade" }), // sólo tipo sala
    horaDesde: varchar("hora_desde", { length: 5 }), // "HH:MM"; null = todo el día
    horaHasta: varchar("hora_hasta", { length: 5 }),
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
    // Firma de la nota aclaratoria: la pone un trigger, igual que en la consulta.
    autorNombre: varchar("autor_nombre", { length: 120 }),
    autorRegistro: varchar("autor_registro", { length: 40 }),
    autorFirma: text("autor_firma"),
    huella: varchar("huella", { length: 64 }),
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
  "guardar_ficha_aparatologia",
  "guardar_ficha_nutricion",
  "imprimir_hc",
  "descargar_hc", // PDF de la historia
  "exportar_interop", // JSON/FHIR para interoperabilidad
  "consentimiento", // firmó, envió o revocó un consentimiento
  "descargar_documento", // PDF de consentimiento o factura
  "factura_electronica",
  "configuracion", // cambió parámetros del sistema
  "archivar_hc",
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
    agente: varchar("agente", { length: 300 }), // navegador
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
  ivaPorcentaje: integer("iva_porcentaje").notNull().default(19), // se aplica sólo si no es exento; el precio ya lo incluye
  categoria: varchar("categoria", { length: 60 }),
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
    tipo: varchar("tipo", { length: 10 }).notNull(), // entrada | salida | venta | ajuste | baja
    cantidad: integer("cantidad").notNull(), // con signo: entradas +, salidas y ventas −
    precioUnitario: numeric("precio_unitario", { precision: 12, scale: 2 }), // venta: precio; entrada: costo
    lote: varchar("lote", { length: 40 }),
    venceEn: date("vence_en"),
    nota: varchar("nota", { length: 200 }),
    ventaId: integer("venta_id").references(() => ventasProductos.id),
    turnoId: integer("turno_id").references(() => turnos.id, { onDelete: "set null" }), // consumo en una atención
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

/** Histórico (hasta la migración 0025, que copió sus filas a uso_servicios_terceros). Cada llamada al proveedor de IA: quién, para qué paciente, cuánto se consumió y cuánto costó (aprox.). */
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

/* ───────────── Catálogo CIE-10 ───────────── */

export const cie10 = pgTable(
  "cie10",
  {
    codigo: varchar("codigo", { length: 8 }).primaryKey(),
    nombre: varchar("nombre", { length: 300 }).notNull(),
    busqueda: varchar("busqueda", { length: 320 }).notNull(), // código y nombre sin tildes, en minúsculas
    activo: boolean("activo").notNull().default(true),
  },
  (t) => [index("cie10_busqueda_idx").on(t.busqueda)],
);

/* ───────────── Inteligencia artificial: borradores y consumo ───────────── */

/**
 * Todo texto que produce la IA entra aquí como "sugerido". Sólo pasa a la historia si el profesional lo revisa,
 * lo confirma y firma la consulta: la base rechaza una consulta con borradores suyos sin revisar.
 */
export const borradoresIa = pgTable(
  "borradores_ia",
  {
    id: serial("id").primaryKey(),
    tipo: varchar("tipo", { length: 20 }).notNull(), // dictado | anamnesis_previa
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    turnoId: integer("turno_id").references(() => turnos.id, { onDelete: "set null" }),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id),
    contenido: text("contenido").notNull(), // JSON por secciones, tal como lo sugirió la IA
    modelo: varchar("modelo", { length: 60 }).notNull(),
    estado: varchar("estado", { length: 10 }).notNull().default("sugerido"), // sugerido | revisado | descartado
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    revisadoEn: timestamp("revisado_en", { withTimezone: true }),
    consultaId: integer("consulta_id").references(() => consultas.id),
  },
  (t) => [index("borradores_ia_paciente_idx").on(t.pacienteId, t.usuarioId, t.estado)],
);

/** Cada consumo de un proveedor externo, con el módulo que lo causó y su costo estimado en USD. */
export const usoServiciosTerceros = pgTable(
  "uso_servicios_terceros",
  {
    id: serial("id").primaryKey(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    servicio: varchar("servicio", { length: 12 }).notNull(), // llm | stt | whatsapp | factus
    modulo: varchar("modulo", { length: 30 }).notNull(), // historia | whatsapp | supervision | facturacion | consentimientos | recordatorios
    operacion: varchar("operacion", { length: 40 }).notNull(), // dictado, resumen, intencion, mensaje, plantilla, factura…
    modelo: varchar("modelo", { length: 60 }),
    tokensEntrada: integer("tokens_entrada").notNull().default(0),
    tokensSalida: integer("tokens_salida").notNull().default(0),
    segundos: integer("segundos").notNull().default(0),
    cantidad: integer("cantidad").notNull().default(1),
    costoUsd: doublePrecision("costo_usd").notNull().default(0),
    simulado: boolean("simulado").notNull().default(false),
    usuarioId: integer("usuario_id"),
    pacienteId: integer("paciente_id"),
    conversacionId: integer("conversacion_id"),
    referencia: varchar("referencia", { length: 80 }),
  },
  (t) => [index("uso_fecha_idx").on(t.fecha), index("uso_servicio_fecha_idx").on(t.servicio, t.fecha)],
);

/** Parámetros editables desde la aplicación (JSON validado con Zod en src/lib/configuracion.ts). */
export const configuracion = pgTable("configuracion", {
  clave: varchar("clave", { length: 40 }).primaryKey(),
  valor: text("valor").notNull(),
  actualizadoPor: integer("actualizado_por").references(() => usuarios.id),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────── Facturación electrónica DIAN (Factus) ───────────── */

/** Rangos de numeración autorizados por la DIAN, sincronizados desde Factus o cargados a mano. */
export const feRangos = pgTable("fe_rangos", {
  id: serial("id").primaryKey(),
  factusId: integer("factus_id").unique(), // id del rango en Factus
  prefijo: varchar("prefijo", { length: 10 }).notNull(),
  resolucion: varchar("resolucion", { length: 40 }),
  desde: integer("desde").notNull(),
  hasta: integer("hasta").notNull(),
  siguiente: integer("siguiente").notNull(),
  vigenteDesde: date("vigente_desde"),
  vigenteHasta: date("vigente_hasta"),
  activo: boolean("activo").notNull().default(true),
});

export const facturasElectronicas = pgTable(
  "facturas_electronicas",
  {
    id: serial("id").primaryKey(),
    referencia: varchar("referencia", { length: 40 }).notNull().unique(), // reference_code de Factus: evita emitir dos veces
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    pacienteId: integer("paciente_id").references(() => pacientes.id),
    turnoId: integer("turno_id").references(() => turnos.id),
    ventaId: integer("venta_id").references(() => ventasProductos.id),
    rangoId: integer("rango_id").references(() => feRangos.id),
    estado: varchar("estado", { length: 10 }).notNull().default("borrador"), // borrador | enviada | aceptada | rechazada | anulada
    // Datos fiscales del cliente, copiados al crear la factura
    salud: boolean("salud").notNull().default(false), // factura del sector salud (SS-SinAporte): va con los RIPS de la cita
    clienteTipoDoc: varchar("cliente_tipo_doc", { length: 4 }).notNull(), // CC | TI | CE | PA | RC | NIT
    clienteDocumento: varchar("cliente_documento", { length: 30 }).notNull(),
    clienteDv: varchar("cliente_dv", { length: 1 }),
    clienteNombre: varchar("cliente_nombre", { length: 200 }).notNull(),
    clienteEmail: varchar("cliente_email", { length: 120 }),
    clienteTelefono: varchar("cliente_telefono", { length: 30 }),
    clienteDireccion: varchar("cliente_direccion", { length: 200 }),
    clienteMunicipio: varchar("cliente_municipio", { length: 5 }), // DANE
    metodoPago: varchar("metodo_pago", { length: 14 }).notNull().default("efectivo"),
    venceEn: date("vence_en"), // con fecha = crédito; null = contado
    observacion: varchar("observacion", { length: 250 }),
    subtotal: numeric("subtotal", { precision: 14, scale: 2 }).notNull().default("0"), // sin IVA, con descuento aplicado
    descuento: numeric("descuento", { precision: 14, scale: 2 }).notNull().default("0"),
    iva: numeric("iva", { precision: 14, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 14, scale: 2 }).notNull().default("0"),
    // Respuesta de Factus / DIAN
    numero: varchar("numero", { length: 30 }),
    cufe: varchar("cufe", { length: 120 }),
    qr: text("qr"),
    pdfId: integer("pdf_id").references(() => documentos.id),
    xmlId: integer("xml_id").references(() => documentos.id),
    errores: text("errores"),
    simulada: boolean("simulada").notNull().default(false), // emitida en pruebas (simulador local o sandbox de Factus): sin validez fiscal
    creadoPor: integer("creado_por").references(() => usuarios.id),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    validadaEn: timestamp("validada_en", { withTimezone: true }),
    enviadaPacienteEn: timestamp("enviada_paciente_en", { withTimezone: true }),
  },
  (t) => [
    index("fe_fecha_idx").on(t.creadoEn),
    index("fe_estado_idx").on(t.estado, t.creadoEn),
    index("fe_paciente_idx").on(t.pacienteId),
    // Una cita o una venta se factura una sola vez (salvo que la anterior se haya anulado).
    uniqueIndex("fe_turno_unico").on(t.turnoId).where(sql`${t.estado} <> 'anulada'`),
    uniqueIndex("fe_venta_unica").on(t.ventaId).where(sql`${t.estado} <> 'anulada'`),
  ],
);

export const feItems = pgTable(
  "fe_items",
  {
    id: serial("id").primaryKey(),
    facturaId: integer("factura_id")
      .notNull()
      .references(() => facturasElectronicas.id, { onDelete: "cascade" }),
    codigo: varchar("codigo", { length: 40 }).notNull(),
    descripcion: varchar("descripcion", { length: 200 }).notNull(),
    cantidad: integer("cantidad").notNull(),
    precioUnitario: numeric("precio_unitario", { precision: 14, scale: 2 }).notNull(), // con IVA incluido
    descuentoPct: numeric("descuento_pct", { precision: 5, scale: 2 }).notNull().default("0"),
    ivaPct: integer("iva_pct").notNull().default(0),
    excluido: boolean("excluido").notNull().default(true), // servicios de salud: excluidos de IVA
    subtotal: numeric("subtotal", { precision: 14, scale: 2 }).notNull(),
    iva: numeric("iva", { precision: 14, scale: 2 }).notNull(),
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
  },
  (t) => [index("fe_items_idx").on(t.facturaId)],
);

/** Bitácora de cada factura: envíos, respuestas, rechazos y reenvíos. Sólo se agrega. */
export const feEventos = pgTable(
  "fe_eventos",
  {
    id: serial("id").primaryKey(),
    facturaId: integer("factura_id")
      .notNull()
      .references(() => facturasElectronicas.id, { onDelete: "cascade" }),
    estado: varchar("estado", { length: 12 }).notNull(),
    detalle: text("detalle"),
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fe_eventos_idx").on(t.facturaId, t.fecha)],
);

/* ───────────── Supervisión de calidad ───────────── */

/** Evaluación automática de lo que respondió una asesora (o el asistente) en una conversación. */
export const evaluacionesChat = pgTable(
  "evaluaciones_chat",
  {
    id: serial("id").primaryKey(),
    clave: varchar("clave", { length: 60 }).notNull().unique(), // conversación-asesora-último mensaje: no se repite
    conversacionId: integer("conversacion_id")
      .notNull()
      .references(() => waConversaciones.id, { onDelete: "cascade" }),
    asesoraId: integer("asesora_id").references(() => usuarios.id), // null = asistente automático
    fecha: timestamp("fecha", { withTimezone: true }).notNull(), // última respuesta evaluada
    mensajes: integer("mensajes").notNull(),
    cortesia: integer("cortesia").notNull(), // 1 a 5
    claridad: integer("claridad").notNull(),
    exactitud: integer("exactitud").notNull(),
    justificacion: text("justificacion").notNull(),
    primeraRespuestaMin: doublePrecision("primera_respuesta_min"),
    promedioRespuestaMin: doublePrecision("promedio_respuesta_min"),
    molestia: boolean("molestia").notNull().default(false),
    modelo: varchar("modelo", { length: 60 }).notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("evaluaciones_fecha_idx").on(t.fecha), index("evaluaciones_asesora_idx").on(t.asesoraId, t.fecha)],
);

export const alertasCalidad = pgTable(
  "alertas_calidad",
  {
    id: serial("id").primaryKey(),
    clave: varchar("clave", { length: 80 }).notNull().unique(),
    conversacionId: integer("conversacion_id")
      .notNull()
      .references(() => waConversaciones.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 20 }).notNull(), // molestia | lenguaje | urgencia | demora | desatencion
    severidad: varchar("severidad", { length: 8 }).notNull().default("media"), // media | alta
    detalle: varchar("detalle", { length: 400 }).notNull(),
    asesoraId: integer("asesora_id").references(() => usuarios.id),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    atendidaPor: integer("atendida_por").references(() => usuarios.id),
    atendidaEn: timestamp("atendida_en", { withTimezone: true }),
  },
  (t) => [index("alertas_calidad_idx").on(t.atendidaEn, t.creadaEn)],
);

export const resumenesCalidad = pgTable(
  "resumenes_calidad",
  {
    id: serial("id").primaryKey(),
    periodo: varchar("periodo", { length: 8 }).notNull(), // diario | semanal
    desde: date("desde").notNull(),
    hasta: date("hasta").notNull(),
    contenido: text("contenido").notNull(), // JSON: cifras, hallazgos, cuellos de botella y acciones
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("resumenes_periodo_idx").on(t.periodo, t.desde)],
);

export type FacturaElectronica = typeof facturasElectronicas.$inferSelect;
export type FeItem = typeof feItems.$inferSelect;
export type Conversacion = typeof waConversaciones.$inferSelect;

/** Informe mensual enviado por correo. El automático se reserva por mes (índice único), así nunca sale dos veces. */
export const informesMensuales = pgTable(
  "informes_mensuales",
  {
    id: serial("id").primaryKey(),
    mes: varchar("mes", { length: 7 }).notNull(), // YYYY-MM
    automatico: boolean("automatico").notNull().default(false),
    correos: text("correos").array().notNull(),
    estado: varchar("estado", { length: 12 }).notNull().default("enviando"), // enviando, enviado, fallido
    simulado: boolean("simulado").notNull().default(false),
    intentos: integer("intentos").notNull().default(1),
    error: text("error"),
    enviadoPor: integer("enviado_por").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("informes_mensuales_auto_mes").on(t.mes).where(sql`${t.automatico}`)],
);

/** Pedidos de ayuda del equipo: quién, desde qué pantalla, y la respuesta de la administración. */
export const solicitudesSoporte = pgTable(
  "solicitudes_soporte",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id),
    tipo: varchar("tipo", { length: 12 }).notNull(), // error | duda | idea
    pantalla: varchar("pantalla", { length: 60 }),
    urgente: boolean("urgente").notNull().default(false), // no puede trabajar
    detalle: text("detalle").notNull(),
    estado: varchar("estado", { length: 12 }).notNull().default("abierta"), // abierta | resuelta
    respuesta: text("respuesta"),
    respondidaPor: integer("respondida_por").references(() => usuarios.id),
    respondidaEn: timestamp("respondida_en", { withTimezone: true }),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("solicitudes_soporte_usuario_idx").on(t.usuarioId, t.creadaEn)],
);

/** Fotos de práctica (capacitación y presentaciones). Van aparte de las clínicas para poder borrarlas: no pertenecen a ningún paciente. */
export const fotosPractica = pgTable(
  "fotos_practica",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 10 }).notNull(),
    zona: varchar("zona", { length: 120 }),
    datos: text("datos").notNull(),
    miniatura: text("miniatura").notNull(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fotos_practica_usuario_idx").on(t.usuarioId, t.fecha)],
);

/* ───────────── Mapa facial: toxina, rellenos y bioestimuladores ───────────── */

/** Una aplicación firmada: qué se puso, dónde y de qué lote. Un trigger impide cambiarla o borrarla; un error se anula con motivo. */
export const aplicacionesFaciales = pgTable(
  "aplicaciones_faciales",
  {
    id: serial("id").primaryKey(),
    clave: varchar("clave", { length: 36 }).notNull().unique(), // la pone el navegador: un doble toque no la guarda dos veces
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id),
    profesionalId: integer("profesional_id")
      .notNull()
      .references(() => profesionales.id),
    registradaPor: integer("registrada_por")
      .notNull()
      .references(() => usuarios.id),
    autorNombre: varchar("autor_nombre", { length: 120 }).notNull(),
    autorRegistro: varchar("autor_registro", { length: 40 }).notNull(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull(),
    contenido: text("contenido").notNull(), // JSON: productos (con lote), puntos (posición y cantidad) y nota
    huella: varchar("huella", { length: 64 }).notNull(),
  },
  (t) => [index("aplicaciones_paciente_idx").on(t.pacienteId, t.fecha)],
);

export const aplicacionAnulaciones = pgTable("aplicacion_anulaciones", {
  aplicacionId: integer("aplicacion_id")
    .primaryKey()
    .references(() => aplicacionesFaciales.id),
  motivo: varchar("motivo", { length: 300 }).notNull(),
  autor: varchar("autor", { length: 120 }).notNull(),
  anuladaPor: integer("anulada_por")
    .notNull()
    .references(() => usuarios.id),
  fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
});

/** Fecha de retoque que fijó el profesional. No es parte de lo firmado: se puede mover o quitar. */
export const retoques = pgTable(
  "retoques",
  {
    id: serial("id").primaryKey(),
    aplicacionId: integer("aplicacion_id")
      .notNull()
      .unique()
      .references(() => aplicacionesFaciales.id),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id),
    fecha: date("fecha").notNull(),
    estado: varchar("estado", { length: 10 }).notNull().default("pendiente"), // pendiente | avisado | cancelado
    avisadoEn: timestamp("avisado_en", { withTimezone: true }),
    simulado: boolean("simulado").notNull().default(false), // el aviso se procesó en modo de prueba
  },
  (t) => [index("retoques_fecha_idx").on(t.estado, t.fecha), index("retoques_paciente_idx").on(t.pacienteId)],
);

/* ───────────── Cuenta del paciente: saldo a favor, tarjetas de regalo, tareas y alertas ───────────── */

/** Tarjeta de regalo. El dinero entra a caja al venderla; al canjearla pasa al saldo a favor de quien la usa. No vence. */
export const tarjetasRegalo = pgTable(
  "tarjetas_regalo",
  {
    id: serial("id").primaryKey(),
    codigo: varchar("codigo", { length: 12 }).notNull().unique(),
    monto: numeric("monto", { precision: 12, scale: 2 }).notNull(),
    compradorId: integer("comprador_id")
      .notNull()
      .references(() => pacientes.id),
    para: varchar("para", { length: 80 }).notNull(),
    mensaje: varchar("mensaje", { length: 200 }),
    pagoId: integer("pago_id")
      .notNull()
      .references(() => pagos.id),
    vendidaPor: integer("vendida_por").references(() => usuarios.id),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    canjeadaPor: integer("canjeada_por").references(() => pacientes.id),
    canjeadaEn: timestamp("canjeada_en", { withTimezone: true }),
    anulada: boolean("anulada").notNull().default(false),
  },
  (t) => [index("tarjetas_comprador_idx").on(t.compradorId), index("tarjetas_canje_idx").on(t.canjeadaPor)],
);

/** Libro del saldo a favor: positivo entra, negativo sale. El saldo es la suma; un trigger impide corregir o borrar filas. */
export const movimientosSaldo = pgTable(
  "movimientos_saldo",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id),
    monto: numeric("monto", { precision: 12, scale: 2 }).notNull(),
    concepto: varchar("concepto", { length: 180 }).notNull(),
    pagoId: integer("pago_id").references(() => pagos.id),
    tarjetaId: integer("tarjeta_id").unique().references(() => tarjetasRegalo.id), // una tarjeta se carga una sola vez
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("movimientos_saldo_paciente_idx").on(t.pacienteId, t.fecha)],
);

/** Notas de trabajo sobre un paciente. No son historia clínica: las ve recepción. */
export const notasPaciente = pgTable(
  "notas_paciente",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 8 }).notNull(), // tarea | alerta
    texto: varchar("texto", { length: 300 }).notNull(),
    para: date("para"), // cuándo hay que hacerla
    autorId: integer("autor_id").references(() => usuarios.id),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    cerradaEn: timestamp("cerrada_en", { withTimezone: true }),
    cerradaPor: integer("cerrada_por").references(() => usuarios.id),
  },
  (t) => [index("notas_paciente_idx").on(t.pacienteId, t.cerradaEn)],
);

/* ───────────── Vitrina de resultados y pacientes por recuperar ───────────── */

/** Antes y después que la clínica muestra. Sólo se ve mientras la autorización de difusión del paciente siga vigente. */
export const casosVitrina = pgTable(
  "casos_vitrina",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    antesId: integer("antes_id")
      .notNull()
      .references(() => fotosPaciente.id),
    despuesId: integer("despues_id")
      .notNull()
      .references(() => fotosPaciente.id),
    titulo: varchar("titulo", { length: 80 }).notNull(), // tratamiento o zona; nunca el nombre del paciente
    creadoPor: integer("creado_por").references(() => usuarios.id),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    retiradoEn: timestamp("retirado_en", { withTimezone: true }),
  },
  (t) => [uniqueIndex("casos_vitrina_par").on(t.antesId, t.despuesId)],
);

/**
 * Comparación medida de un par de fotos que el profesional revisó y guardó. No se corrige ni se borra: se anula con motivo.
 * Es una medida de apoyo sobre la foto, no un diagnóstico.
 */
export const medicionesFoto = pgTable(
  "mediciones_foto",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    antesId: integer("antes_id")
      .notNull()
      .references(() => fotosPaciente.id),
    despuesId: integer("despues_id")
      .notNull()
      .references(() => fotosPaciente.id),
    modo: varchar("modo", { length: 10 }).notNull(), // mancha | rojo
    zonas: jsonb("zonas").$type<{ x: number; y: number; rx: number; ry: number }[]>().notNull(),
    areaAntes: doublePrecision("area_antes").notNull(), // % de la zona marcada
    areaDespues: doublePrecision("area_despues").notNull(),
    tonoAntes: doublePrecision("tono_antes").notNull(), // diferencia con la piel de alrededor
    tonoDespues: doublePrecision("tono_despues").notNull(),
    cambio: doublePrecision("cambio").notNull(), // % ; positivo: se nota menos
    avisos: jsonb("avisos").$type<string[]>().notNull(),
    nota: varchar("nota", { length: 500 }),
    autor: varchar("autor", { length: 120 }).notNull(),
    registradoPor: integer("registrado_por")
      .notNull()
      .references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
    anuladaEn: timestamp("anulada_en", { withTimezone: true }),
    anuladaPor: varchar("anulada_por", { length: 120 }),
    motivoAnulacion: varchar("motivo_anulacion", { length: 300 }),
  },
  (t) => [index("mediciones_foto_paciente").on(t.pacienteId, t.fecha)],
);

/** A quién se le escribió para que vuelva y quién pidió que no le escriban. Manda la última marca de cada tipo. */
export const contactosRecuperacion = pgTable(
  "contactos_recuperacion",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 12 }).notNull(), // escrito | no_escribir | incluir
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contactos_recuperacion_idx").on(t.pacienteId, t.fecha)],
);

/** Pacientes que quieren venir antes si se libera una hora. */
export const listaEspera = pgTable(
  "lista_espera",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    servicioId: integer("servicio_id").references(() => servicios.id),
    nota: varchar("nota", { length: 200 }),
    creadoPor: integer("creado_por").references(() => usuarios.id),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    cerradaEn: timestamp("cerrada_en", { withTimezone: true }),
  },
  (t) => [index("lista_espera_sede").on(t.sedeId, t.cerradaEn)],
);

/** A quién se le ofreció la hora de una cita cancelada. */
export const ofertasHueco = pgTable(
  "ofertas_hueco",
  {
    id: serial("id").primaryKey(),
    turnoId: integer("turno_id")
      .notNull()
      .references(() => turnos.id, { onDelete: "cascade" }),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    respuesta: varchar("respuesta", { length: 10 }).notNull(), // escrito | no
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ofertas_hueco_unica").on(t.turnoId, t.pacienteId)],
);

/** Contacto con el paciente después de un procedimiento: cuándo se le escribió, qué contestó y qué hizo el profesional. */
export const seguimientos = pgTable(
  "seguimientos",
  {
    id: serial("id").primaryKey(),
    turnoId: integer("turno_id")
      .notNull()
      .references(() => turnos.id, { onDelete: "cascade" }),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    dia: integer("dia").notNull(), // días después de la cita
    estado: varchar("estado", { length: 15 }).notNull(), // escrito | bien | molestias | revisar | sin_respuesta
    nota: varchar("nota", { length: 500 }),
    escritoEn: timestamp("escrito_en", { withTimezone: true }).notNull().defaultNow(),
    respondidoEn: timestamp("respondido_en", { withTimezone: true }),
    registradoPor: integer("registrado_por").references(() => usuarios.id), // null: lo mandó el sistema
    revision: varchar("revision", { length: 500 }),
    revisadoEn: timestamp("revisado_en", { withTimezone: true }),
    revisadoPor: varchar("revisado_por", { length: 120 }),
  },
  (t) => [uniqueIndex("seguimientos_turno_dia").on(t.turnoId, t.dia), index("seguimientos_estado").on(t.estado, t.escritoEn)],
);

/** Mensajes que salen una sola vez por cita: pedir la opinión e invitar a volver. */
export const avisosCita = pgTable(
  "avisos_cita",
  {
    id: serial("id").primaryKey(),
    turnoId: integer("turno_id")
      .notNull()
      .references(() => turnos.id, { onDelete: "cascade" }),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 10 }).notNull(), // opinion | volver
    simulado: boolean("simulado").notNull().default(false), // se procesó en modo de prueba
    enviadoEn: timestamp("enviado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("avisos_cita_turno_tipo").on(t.turnoId, t.tipo), index("avisos_cita_paciente").on(t.pacienteId, t.tipo, t.enviadoEn)],
);

/** Mensajes automáticos al paciente que no nacen de una atención (cumpleaños, presupuesto, paquete…). `referencia` evita repetirlos. */
export const avisosPaciente = pgTable(
  "avisos_paciente",
  {
    id: serial("id").primaryKey(),
    pacienteId: integer("paciente_id")
      .notNull()
      .references(() => pacientes.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 16 }).notNull(), // inasistencias | paquetes | presupuestos | saldos | cumpleanos
    referencia: varchar("referencia", { length: 40 }).notNull(),
    simulado: boolean("simulado").notNull().default(false), // se procesó en modo de prueba
    enviadoEn: timestamp("enviado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("avisos_paciente_unico").on(t.tipo, t.referencia), index("avisos_paciente_idx").on(t.pacienteId, t.enviadoEn)],
);

/* ───────────── Historial del software anterior ───────────── */

/**
 * Cajas cerradas antes de empezar con este software. Sólo traen el total recaudado (sin medios de pago ni conteo),
 * por eso no son `cajas`: un arqueo inventado saldría como faltante. Suman a los ingresos del día.
 */
export const cajasAnteriores = pgTable(
  "cajas_anteriores",
  {
    id: serial("id").primaryKey(),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    fecha: date("fecha").notNull(),
    responsable: varchar("responsable", { length: 120 }).notNull(),
    abiertaEn: timestamp("abierta_en", { withTimezone: true }).notNull(),
    cerradaEn: timestamp("cerrada_en", { withTimezone: true }), // null = seguía abierta allá al traerla
    recaudado: numeric("recaudado", { precision: 14, scale: 2 }).notNull(),
  },
  (t) => [uniqueIndex("cajas_anteriores_unica").on(t.sedeId, t.fecha, t.responsable, t.abiertaEn)],
);

/** Totales por mes del software anterior. `ventas`, si está, manda sobre la suma de las cajas de ese mes. */
export const mesesAnteriores = pgTable(
  "meses_anteriores",
  {
    id: serial("id").primaryKey(),
    sedeId: integer("sede_id")
      .notNull()
      .references(() => sedes.id),
    mes: varchar("mes", { length: 7 }).notNull(), // YYYY-MM
    ventas: numeric("ventas", { precision: 14, scale: 2 }),
    citas: integer("citas").notNull().default(0),
    atendidas: integer("atendidas").notNull().default(0),
    llegaron: integer("llegaron").notNull().default(0), // llegaron y nadie las marcó como atendidas
    confirmadas: integer("confirmadas").notNull().default(0),
    sinConfirmar: integer("sin_confirmar").notNull().default(0),
    ausentes: integer("ausentes").notNull().default(0),
    suspendidas: integer("suspendidas").notNull().default(0),
    eliminadas: integer("eliminadas").notNull().default(0),
  },
  (t) => [uniqueIndex("meses_anteriores_unico").on(t.sedeId, t.mes)],
);

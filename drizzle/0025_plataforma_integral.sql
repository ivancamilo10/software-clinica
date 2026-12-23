ALTER TYPE "public"."accion_auditoria" ADD VALUE 'imprimir_hc';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'descargar_hc';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'exportar_interop';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'consentimiento';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'descargar_documento';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'factura_electronica';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'configuracion';--> statement-breakpoint
ALTER TYPE "public"."accion_auditoria" ADD VALUE 'archivar_hc';--> statement-breakpoint
ALTER TYPE "public"."estado_turno" ADD VALUE 'en_atencion';--> statement-breakpoint
ALTER TYPE "public"."estado_turno" ADD VALUE 'reprogramado';--> statement-breakpoint
ALTER TYPE "public"."rol_usuario" ADD VALUE 'auditor';--> statement-breakpoint
ALTER TYPE "public"."tipo_bloqueo" ADD VALUE 'sala';--> statement-breakpoint
CREATE TABLE "alertas_calidad" (
	"id" serial PRIMARY KEY NOT NULL,
	"clave" varchar(80) NOT NULL,
	"conversacion_id" integer NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"severidad" varchar(8) DEFAULT 'media' NOT NULL,
	"detalle" varchar(400) NOT NULL,
	"asesora_id" integer,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"atendida_por" integer,
	"atendida_en" timestamp with time zone,
	CONSTRAINT "alertas_calidad_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
CREATE TABLE "anamnesis_previas" (
	"id" serial PRIMARY KEY NOT NULL,
	"turno_id" integer NOT NULL,
	"paciente_id" integer NOT NULL,
	"conversacion_id" integer,
	"estado" varchar(10) DEFAULT 'enviada' NOT NULL,
	"respuestas" text DEFAULT '{}' NOT NULL,
	"enviada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"completada_en" timestamp with time zone,
	CONSTRAINT "anamnesis_previas_turno_id_unique" UNIQUE("turno_id")
);
--> statement-breakpoint
CREATE TABLE "borradores_ia" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"paciente_id" integer NOT NULL,
	"turno_id" integer,
	"usuario_id" integer NOT NULL,
	"contenido" text NOT NULL,
	"modelo" varchar(60) NOT NULL,
	"estado" varchar(10) DEFAULT 'sugerido' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"revisado_en" timestamp with time zone,
	"consulta_id" integer
);
--> statement-breakpoint
CREATE TABLE "cie10" (
	"codigo" varchar(8) PRIMARY KEY NOT NULL,
	"nombre" varchar(300) NOT NULL,
	"busqueda" varchar(320) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cola_envios" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"clave" varchar(120) NOT NULL,
	"payload" text NOT NULL,
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"proximo_intento" timestamp with time zone DEFAULT now() NOT NULL,
	"error" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"hecho_en" timestamp with time zone,
	CONSTRAINT "cola_envios_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
CREATE TABLE "configuracion" (
	"clave" varchar(40) PRIMARY KEY NOT NULL,
	"valor" text NOT NULL,
	"actualizado_por" integer,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documentos" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"paciente_id" integer,
	"referencia_id" integer,
	"nombre" varchar(160) NOT NULL,
	"mime" varchar(60) NOT NULL,
	"contenido" text,
	"ruta" varchar(300),
	"bytes" integer NOT NULL,
	"huella" varchar(64) NOT NULL,
	"creado_por" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evaluaciones_chat" (
	"id" serial PRIMARY KEY NOT NULL,
	"clave" varchar(60) NOT NULL,
	"conversacion_id" integer NOT NULL,
	"asesora_id" integer,
	"fecha" timestamp with time zone NOT NULL,
	"mensajes" integer NOT NULL,
	"cortesia" integer NOT NULL,
	"claridad" integer NOT NULL,
	"exactitud" integer NOT NULL,
	"justificacion" text NOT NULL,
	"primera_respuesta_min" double precision,
	"promedio_respuesta_min" double precision,
	"molestia" boolean DEFAULT false NOT NULL,
	"modelo" varchar(60) NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluaciones_chat_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
CREATE TABLE "facturas_electronicas" (
	"id" serial PRIMARY KEY NOT NULL,
	"referencia" varchar(40) NOT NULL,
	"sede_id" integer NOT NULL,
	"paciente_id" integer,
	"turno_id" integer,
	"venta_id" integer,
	"rango_id" integer,
	"estado" varchar(10) DEFAULT 'borrador' NOT NULL,
	"cliente_tipo_doc" varchar(4) NOT NULL,
	"cliente_documento" varchar(30) NOT NULL,
	"cliente_dv" varchar(1),
	"cliente_nombre" varchar(200) NOT NULL,
	"cliente_email" varchar(120),
	"cliente_telefono" varchar(30),
	"cliente_direccion" varchar(200),
	"cliente_municipio" varchar(5),
	"metodo_pago" varchar(14) DEFAULT 'efectivo' NOT NULL,
	"vence_en" date,
	"observacion" varchar(250),
	"subtotal" numeric(14, 2) DEFAULT '0' NOT NULL,
	"descuento" numeric(14, 2) DEFAULT '0' NOT NULL,
	"iva" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"numero" varchar(30),
	"cufe" varchar(120),
	"qr" text,
	"pdf_id" integer,
	"xml_id" integer,
	"errores" text,
	"simulada" boolean DEFAULT false NOT NULL,
	"creado_por" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"validada_en" timestamp with time zone,
	"enviada_paciente_en" timestamp with time zone,
	CONSTRAINT "facturas_electronicas_referencia_unique" UNIQUE("referencia")
);
--> statement-breakpoint
CREATE TABLE "fe_eventos" (
	"id" serial PRIMARY KEY NOT NULL,
	"factura_id" integer NOT NULL,
	"estado" varchar(12) NOT NULL,
	"detalle" text,
	"usuario_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fe_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"factura_id" integer NOT NULL,
	"codigo" varchar(40) NOT NULL,
	"descripcion" varchar(200) NOT NULL,
	"cantidad" integer NOT NULL,
	"precio_unitario" numeric(14, 2) NOT NULL,
	"descuento_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"iva_pct" integer DEFAULT 0 NOT NULL,
	"excluido" boolean DEFAULT true NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fe_rangos" (
	"id" serial PRIMARY KEY NOT NULL,
	"factus_id" integer,
	"prefijo" varchar(10) NOT NULL,
	"resolucion" varchar(40),
	"desde" integer NOT NULL,
	"hasta" integer NOT NULL,
	"siguiente" integer NOT NULL,
	"vigente_desde" date,
	"vigente_hasta" date,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "fe_rangos_factus_id_unique" UNIQUE("factus_id")
);
--> statement-breakpoint
CREATE TABLE "resumenes_calidad" (
	"id" serial PRIMARY KEY NOT NULL,
	"periodo" varchar(8) NOT NULL,
	"desde" date NOT NULL,
	"hasta" date NOT NULL,
	"contenido" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salas" (
	"id" serial PRIMARY KEY NOT NULL,
	"sede_id" integer NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"descripcion" varchar(200),
	"activa" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "servicio_salas" (
	"servicio_id" integer NOT NULL,
	"sala_id" integer NOT NULL,
	CONSTRAINT "servicio_salas_servicio_id_sala_id_pk" PRIMARY KEY("servicio_id","sala_id")
);
--> statement-breakpoint
CREATE TABLE "solicitudes_consentimiento" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" varchar(64) NOT NULL,
	"paciente_id" integer NOT NULL,
	"turno_id" integer,
	"servicio_id" integer,
	"profesional_id" integer,
	"plantilla_id" integer NOT NULL,
	"procedimiento" varchar(200),
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"vence_en" timestamp with time zone NOT NULL,
	"enviado_en" timestamp with time zone,
	"consentimiento_id" integer,
	"creado_por" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "solicitudes_consentimiento_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "uso_servicios_terceros" (
	"id" serial PRIMARY KEY NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"servicio" varchar(12) NOT NULL,
	"modulo" varchar(30) NOT NULL,
	"operacion" varchar(40) NOT NULL,
	"modelo" varchar(60),
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_salida" integer DEFAULT 0 NOT NULL,
	"segundos" integer DEFAULT 0 NOT NULL,
	"cantidad" integer DEFAULT 1 NOT NULL,
	"costo_usd" double precision DEFAULT 0 NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"usuario_id" integer,
	"paciente_id" integer,
	"conversacion_id" integer,
	"referencia" varchar(80)
);
--> statement-breakpoint
CREATE TABLE "wa_eventos" (
	"id" serial PRIMARY KEY NOT NULL,
	"conversacion_id" integer NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"turno_id" integer,
	"usuario_id" integer,
	"detalle" varchar(300),
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "agente" varchar(300);--> statement-breakpoint
ALTER TABLE "bloqueos" ADD COLUMN "sala_id" integer;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD COLUMN "hora_desde" varchar(5);--> statement-breakpoint
ALTER TABLE "bloqueos" ADD COLUMN "hora_hasta" varchar(5);--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD COLUMN "turno_id" integer;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD COLUMN "servicio_id" integer;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD COLUMN "medio" varchar(10) DEFAULT 'pantalla' NOT NULL;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD COLUMN "agente" varchar(300);--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "enfermedad_actual" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "evolucion" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "ia_asistida" boolean;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "autor_nombre" varchar(120);--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "autor_registro" varchar(40);--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "autor_firma" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "autor_usuario_id" integer;--> statement-breakpoint
ALTER TABLE "enmiendas" ADD COLUMN "autor_nombre" varchar(120);--> statement-breakpoint
ALTER TABLE "enmiendas" ADD COLUMN "autor_registro" varchar(40);--> statement-breakpoint
ALTER TABLE "enmiendas" ADD COLUMN "autor_firma" text;--> statement-breakpoint
ALTER TABLE "enmiendas" ADD COLUMN "huella" varchar(64);--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD COLUMN "turno_id" integer;--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "telefono_whatsapp" varchar(30);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "municipio" varchar(80);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "municipio_codigo" varchar(5);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "ocupacion" varchar(80);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "fototipo" integer;--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "estado_civil" varchar(20);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "emergencia_nombre" varchar(120);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "emergencia_telefono" varchar(30);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "emergencia_parentesco" varchar(40);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "ultima_atencion" date;--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "fecha_retencion_minima" date;--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "archivado_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN "iva_porcentaje" integer DEFAULT 19 NOT NULL;--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN "categoria" varchar(60);--> statement-breakpoint
ALTER TABLE "profesionales" ADD COLUMN "firma" text;--> statement-breakpoint
ALTER TABLE "recordatorios" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "duracion" integer;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "plantilla_consentimiento_id" integer;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "iva_porcentaje" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "preparacion" text;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "indicaciones" text;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "agendable_whatsapp" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "precio_publico" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "sala_id" integer;--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "reprogramado_de" integer;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "modo" varchar(10) DEFAULT 'bot' NOT NULL;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "contexto" text;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "prioridad" varchar(10) DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "motivo_escalamiento" varchar(200);--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "resumen_escalamiento" text;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "escalada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "simulada" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD COLUMN "inicio_en" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "wa_mensajes" ADD COLUMN "documento_id" integer;--> statement-breakpoint
ALTER TABLE "wa_mensajes" ADD COLUMN "intencion" varchar(20);--> statement-breakpoint
ALTER TABLE "wa_mensajes" ADD COLUMN "error" varchar(300);--> statement-breakpoint
ALTER TABLE "wa_reglas" ADD COLUMN "categoria" varchar(20) DEFAULT 'general' NOT NULL;--> statement-breakpoint
ALTER TABLE "wa_reglas" ADD COLUMN "validada_por" integer;--> statement-breakpoint
ALTER TABLE "wa_reglas" ADD COLUMN "validada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alertas_calidad" ADD CONSTRAINT "alertas_calidad_conversacion_id_wa_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."wa_conversaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alertas_calidad" ADD CONSTRAINT "alertas_calidad_asesora_id_usuarios_id_fk" FOREIGN KEY ("asesora_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alertas_calidad" ADD CONSTRAINT "alertas_calidad_atendida_por_usuarios_id_fk" FOREIGN KEY ("atendida_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anamnesis_previas" ADD CONSTRAINT "anamnesis_previas_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anamnesis_previas" ADD CONSTRAINT "anamnesis_previas_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anamnesis_previas" ADD CONSTRAINT "anamnesis_previas_conversacion_id_wa_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."wa_conversaciones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borradores_ia" ADD CONSTRAINT "borradores_ia_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borradores_ia" ADD CONSTRAINT "borradores_ia_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borradores_ia" ADD CONSTRAINT "borradores_ia_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borradores_ia" ADD CONSTRAINT "borradores_ia_consulta_id_consultas_id_fk" FOREIGN KEY ("consulta_id") REFERENCES "public"."consultas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracion" ADD CONSTRAINT "configuracion_actualizado_por_usuarios_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluaciones_chat" ADD CONSTRAINT "evaluaciones_chat_conversacion_id_wa_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."wa_conversaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluaciones_chat" ADD CONSTRAINT "evaluaciones_chat_asesora_id_usuarios_id_fk" FOREIGN KEY ("asesora_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_venta_id_ventas_productos_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas_productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_rango_id_fe_rangos_id_fk" FOREIGN KEY ("rango_id") REFERENCES "public"."fe_rangos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_pdf_id_documentos_id_fk" FOREIGN KEY ("pdf_id") REFERENCES "public"."documentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_xml_id_documentos_id_fk" FOREIGN KEY ("xml_id") REFERENCES "public"."documentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ADD CONSTRAINT "facturas_electronicas_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fe_eventos" ADD CONSTRAINT "fe_eventos_factura_id_facturas_electronicas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas_electronicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fe_eventos" ADD CONSTRAINT "fe_eventos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fe_items" ADD CONSTRAINT "fe_items_factura_id_facturas_electronicas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas_electronicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salas" ADD CONSTRAINT "salas_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servicio_salas" ADD CONSTRAINT "servicio_salas_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servicio_salas" ADD CONSTRAINT "servicio_salas_sala_id_salas_id_fk" FOREIGN KEY ("sala_id") REFERENCES "public"."salas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_plantilla_id_plantillas_consentimiento_id_fk" FOREIGN KEY ("plantilla_id") REFERENCES "public"."plantillas_consentimiento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_consentimiento_id_consentimientos_firmados_id_fk" FOREIGN KEY ("consentimiento_id") REFERENCES "public"."consentimientos_firmados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ADD CONSTRAINT "solicitudes_consentimiento_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_eventos" ADD CONSTRAINT "wa_eventos_conversacion_id_wa_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."wa_conversaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_eventos" ADD CONSTRAINT "wa_eventos_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_eventos" ADD CONSTRAINT "wa_eventos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alertas_calidad_idx" ON "alertas_calidad" USING btree ("atendida_en","creada_en");--> statement-breakpoint
CREATE INDEX "anamnesis_paciente_idx" ON "anamnesis_previas" USING btree ("paciente_id");--> statement-breakpoint
CREATE INDEX "borradores_ia_paciente_idx" ON "borradores_ia" USING btree ("paciente_id","usuario_id","estado");--> statement-breakpoint
CREATE INDEX "cie10_busqueda_idx" ON "cie10" USING btree ("busqueda");--> statement-breakpoint
CREATE INDEX "cola_pendientes_idx" ON "cola_envios" USING btree ("estado","proximo_intento");--> statement-breakpoint
CREATE INDEX "documentos_ref_idx" ON "documentos" USING btree ("tipo","referencia_id");--> statement-breakpoint
CREATE INDEX "documentos_paciente_idx" ON "documentos" USING btree ("paciente_id");--> statement-breakpoint
CREATE INDEX "evaluaciones_fecha_idx" ON "evaluaciones_chat" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "evaluaciones_asesora_idx" ON "evaluaciones_chat" USING btree ("asesora_id","fecha");--> statement-breakpoint
CREATE INDEX "fe_fecha_idx" ON "facturas_electronicas" USING btree ("creado_en");--> statement-breakpoint
CREATE INDEX "fe_estado_idx" ON "facturas_electronicas" USING btree ("estado","creado_en");--> statement-breakpoint
CREATE INDEX "fe_paciente_idx" ON "facturas_electronicas" USING btree ("paciente_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fe_turno_unico" ON "facturas_electronicas" USING btree ("turno_id") WHERE "facturas_electronicas"."estado" <> 'anulada';--> statement-breakpoint
CREATE UNIQUE INDEX "fe_venta_unica" ON "facturas_electronicas" USING btree ("venta_id") WHERE "facturas_electronicas"."estado" <> 'anulada';--> statement-breakpoint
CREATE INDEX "fe_eventos_idx" ON "fe_eventos" USING btree ("factura_id","fecha");--> statement-breakpoint
CREATE INDEX "fe_items_idx" ON "fe_items" USING btree ("factura_id");--> statement-breakpoint
CREATE UNIQUE INDEX "resumenes_periodo_idx" ON "resumenes_calidad" USING btree ("periodo","desde");--> statement-breakpoint
CREATE UNIQUE INDEX "salas_sede_nombre_idx" ON "salas" USING btree ("sede_id","nombre");--> statement-breakpoint
CREATE INDEX "solicitudes_cons_paciente_idx" ON "solicitudes_consentimiento" USING btree ("paciente_id","estado");--> statement-breakpoint
CREATE INDEX "solicitudes_cons_turno_idx" ON "solicitudes_consentimiento" USING btree ("turno_id");--> statement-breakpoint
CREATE INDEX "uso_fecha_idx" ON "uso_servicios_terceros" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "uso_servicio_fecha_idx" ON "uso_servicios_terceros" USING btree ("servicio","fecha");--> statement-breakpoint
CREATE INDEX "wa_eventos_conv_idx" ON "wa_eventos" USING btree ("conversacion_id","fecha");--> statement-breakpoint
CREATE INDEX "wa_eventos_tipo_idx" ON "wa_eventos" USING btree ("tipo","fecha");--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_sala_id_salas_id_fk" FOREIGN KEY ("sala_id") REFERENCES "public"."salas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD CONSTRAINT "consentimientos_firmados_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD CONSTRAINT "consentimientos_firmados_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_plantilla_consentimiento_id_plantillas_consentimiento_id_fk" FOREIGN KEY ("plantilla_consentimiento_id") REFERENCES "public"."plantillas_consentimiento"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_sala_id_salas_id_fk" FOREIGN KEY ("sala_id") REFERENCES "public"."salas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_reprogramado_de_turnos_id_fk" FOREIGN KEY ("reprogramado_de") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_mensajes" ADD CONSTRAINT "wa_mensajes_documento_id_documentos_id_fk" FOREIGN KEY ("documento_id") REFERENCES "public"."documentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_reglas" ADD CONSTRAINT "wa_reglas_validada_por_usuarios_id_fk" FOREIGN KEY ("validada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consultas_turno_idx" ON "consultas" USING btree ("turno_id");--> statement-breakpoint
CREATE INDEX "consultas_fecha_idx" ON "consultas" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "turnos_sala_inicio_idx" ON "turnos" USING btree ("sala_id","inicio");--> statement-breakpoint
CREATE INDEX "turnos_estado_inicio_idx" ON "turnos" USING btree ("estado","inicio");--> statement-breakpoint
CREATE INDEX "wa_conv_modo_idx" ON "wa_conversaciones" USING btree ("modo","ultimo_mensaje_en");--> statement-breakpoint
CREATE INDEX "wa_conv_paciente_idx" ON "wa_conversaciones" USING btree ("paciente_id");
--> statement-breakpoint
-- Supabase publica el esquema por su API: con RLS activo y sin políticas, sólo entra la aplicación (dueña de las tablas).
ALTER TABLE "alertas_calidad" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "anamnesis_previas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "borradores_ia" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cie10" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cola_envios" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "configuracion" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "documentos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "evaluaciones_chat" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "facturas_electronicas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fe_eventos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fe_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fe_rangos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "resumenes_calidad" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "salas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "servicio_salas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "solicitudes_consentimiento" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "uso_servicios_terceros" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "wa_eventos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- ═════════ Historia clínica: la huella cubre también los campos nuevos y al autor ═════════
-- Los campos nuevos van etiquetados y concat_ws omite los NULL: lo firmado antes conserva su huella.
CREATE OR REPLACE FUNCTION huella_consulta(c consultas) RETURNS varchar LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|',
    c.id, c.paciente_id, c.profesional_id,
    to_char(c.fecha AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    coalesce(c.motivo, ''), coalesce(c.anamnesis, ''), coalesce(c.examen_fisico, ''),
    coalesce(c.diagnostico, ''), coalesce(c.codigo_cie10, ''), coalesce(c.tratamiento, ''), coalesce(c.receta, ''),
    coalesce(c.presion_sistolica::text, ''), coalesce(c.presion_diastolica::text, ''), coalesce(c.frecuencia_cardiaca::text, ''),
    coalesce(c.temperatura::text, ''), coalesce(c.saturacion::text, ''), coalesce(c.peso::text, ''), coalesce(c.talla::text, ''),
    to_char(c.firmada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    'fr=' || c.frecuencia_respiratoria::text, 'ant=' || c.antecedentes, 'rs=' || c.revision_sistemas, 'an=' || c.analisis,
    'dr=' || c.diagnosticos_relacionados, 'td=' || c.tipo_diagnostico, 'fin=' || c.finalidad, 'ce=' || c.causa_externa,
    'ord=' || c.ordenes, 'inc=' || c.incapacidad_dias::text, 'rem=' || c.remision, 'rec=' || c.recomendaciones, 'ctl=' || c.control,
    'ea=' || c.enfermedad_actual, 'evo=' || c.evolucion, 'ia=' || c.ia_asistida::text, 'autor=' || c.autor_nombre,
    'reg=' || c.autor_registro, 'firma=' || encode(sha256(convert_to(c.autor_firma, 'UTF8')), 'hex'), 'uid=' || c.autor_usuario_id::text
  ), 'UTF8')), 'hex')
$$;
--> statement-breakpoint
-- Al firmar se copian nombre, registro y firma del profesional. Con borradores de IA sin revisar no se firma nada.
CREATE OR REPLACE FUNCTION firmar_consulta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.autor_usuario_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM borradores_ia b WHERE b.paciente_id = NEW.paciente_id AND b.usuario_id = NEW.autor_usuario_id
      AND b.estado = 'sugerido' AND b.creado_en > now() - interval '24 hours') THEN
    RAISE EXCEPTION 'IA_SIN_REVISAR: hay borradores de IA sin revisión del profesional.';
  END IF;
  SELECT p.nombre, p.registro, p.firma INTO NEW.autor_nombre, NEW.autor_registro, NEW.autor_firma FROM profesionales p WHERE p.id = NEW.profesional_id;
  NEW.firmada_en := coalesce(NEW.firmada_en, now());
  NEW.huella := huella_consulta(NEW);
  RETURN NEW;
END $$;
--> statement-breakpoint
-- ═════════ Notas aclaratorias: firmadas, con huella e imborrables ═════════
CREATE FUNCTION huella_enmienda(e enmiendas) RETURNS varchar LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', e.id, e.consulta_id, e.profesional_id,
    to_char(e.fecha AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), e.motivo, e.texto, 'autor=' || e.autor_nombre, 'reg=' || e.autor_registro,
    'firma=' || encode(sha256(convert_to(e.autor_firma, 'UTF8')), 'hex')), 'UTF8')), 'hex')
$$;
--> statement-breakpoint
CREATE FUNCTION firmar_enmienda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT p.nombre, p.registro, p.firma INTO NEW.autor_nombre, NEW.autor_registro, NEW.autor_firma FROM profesionales p WHERE p.id = NEW.profesional_id;
  NEW.huella := huella_enmienda(NEW);
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER enmiendas_inmodificables ON "enmiendas";
--> statement-breakpoint
UPDATE "enmiendas" e SET autor_nombre = p.nombre, autor_registro = p.registro FROM profesionales p WHERE p.id = e.profesional_id;
--> statement-breakpoint
UPDATE "enmiendas" e SET huella = huella_enmienda(e);
--> statement-breakpoint
CREATE TRIGGER enmiendas_firmar BEFORE INSERT ON "enmiendas" FOR EACH ROW EXECUTE FUNCTION firmar_enmienda();
--> statement-breakpoint
CREATE TRIGGER enmiendas_inmodificables BEFORE UPDATE OR DELETE ON "enmiendas" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
-- ═════════ Conservación: última atención + 20 años ═════════
CREATE FUNCTION actualizar_retencion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dia date := (NEW.fecha AT TIME ZONE 'America/Bogota')::date;
BEGIN
  UPDATE pacientes SET ultima_atencion = greatest(coalesce(ultima_atencion, dia), dia),
    fecha_retencion_minima = (greatest(coalesce(ultima_atencion, dia), dia) + interval '20 years')::date
  WHERE id = NEW.paciente_id;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER consultas_retencion AFTER INSERT ON "consultas" FOR EACH ROW EXECUTE FUNCTION actualizar_retencion();
--> statement-breakpoint
UPDATE "pacientes" p SET ultima_atencion = x.u, fecha_retencion_minima = (x.u + interval '20 years')::date
FROM (SELECT paciente_id, max((fecha AT TIME ZONE 'America/Bogota')::date) AS u FROM consultas GROUP BY 1) x WHERE x.paciente_id = p.id;
--> statement-breakpoint
CREATE TRIGGER documentos_inalterables BEFORE UPDATE OR DELETE ON "documentos" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER fe_eventos_inalterables BEFORE UPDATE OR DELETE ON "fe_eventos" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER consultas_no_vaciar BEFORE TRUNCATE ON "consultas" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER enmiendas_no_vaciar BEFORE TRUNCATE ON "enmiendas" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER auditoria_no_vaciar BEFORE TRUNCATE ON "auditoria" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER consentimientos_firmados_no_vaciar BEFORE TRUNCATE ON "consentimientos_firmados" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER consentimiento_revocatorias_no_vaciar BEFORE TRUNCATE ON "consentimiento_revocatorias" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER documentos_no_vaciar BEFORE TRUNCATE ON "documentos" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER fotos_paciente_no_vaciar BEFORE TRUNCATE ON "fotos_paciente" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER wa_mensajes_no_vaciar BEFORE TRUNCATE ON "wa_mensajes" FOR EACH STATEMENT EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
-- ═════════ Borradores de IA: lo sugerido no se reescribe (queda la evidencia de qué propuso) ═════════
CREATE FUNCTION borrador_ia_inmodificable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.contenido IS DISTINCT FROM OLD.contenido OR NEW.usuario_id IS DISTINCT FROM OLD.usuario_id OR NEW.paciente_id IS DISTINCT FROM OLD.paciente_id OR OLD.estado <> 'sugerido' AND NEW.estado IS DISTINCT FROM OLD.estado THEN
    RAISE EXCEPTION 'Un borrador de IA no se modifica: se revisa o se descarta.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER borradores_ia_inmodificables BEFORE UPDATE ON "borradores_ia" FOR EACH ROW EXECUTE FUNCTION borrador_ia_inmodificable();
--> statement-breakpoint
-- ═════════ Factura aceptada por la DIAN: sus valores y su cliente ya no cambian ═════════
CREATE FUNCTION factura_aceptada_inmodificable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado IN ('aceptada', 'enviada') THEN RAISE EXCEPTION 'Una factura % no se borra.', OLD.estado; END IF;
    RETURN OLD;
  END IF;
  IF OLD.estado = 'aceptada' AND (NEW.total IS DISTINCT FROM OLD.total OR NEW.iva IS DISTINCT FROM OLD.iva OR NEW.numero IS DISTINCT FROM OLD.numero
     OR NEW.cufe IS DISTINCT FROM OLD.cufe OR NEW.cliente_documento IS DISTINCT FROM OLD.cliente_documento OR NEW.cliente_nombre IS DISTINCT FROM OLD.cliente_nombre OR NEW.estado NOT IN ('aceptada')) THEN
    RAISE EXCEPTION 'La factura % ya fue aceptada por la DIAN: se corrige con una nota crédito.', OLD.numero;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER facturas_electronicas_protegidas BEFORE UPDATE OR DELETE ON "facturas_electronicas" FOR EACH ROW EXECUTE FUNCTION factura_aceptada_inmodificable();
--> statement-breakpoint
-- ═════════ Agenda: la base impide dos citas a la vez del mismo profesional o en la misma sala ═════════
-- El candado por profesional/sala evita que dos reservas simultáneas pasen la comprobación a la vez.
CREATE FUNCTION impedir_cruce_turnos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE inactivos text[] := ARRAY['cancelado', 'reprogramado'];
        fin timestamptz := NEW.inicio + NEW.duracion * interval '1 minute';
BEGIN
  IF NEW.estado::text = ANY (inactivos) THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.inicio = OLD.inicio AND NEW.duracion = OLD.duracion AND NEW.profesional_id = OLD.profesional_id
       AND NEW.sala_id IS NOT DISTINCT FROM OLD.sala_id AND NEW.sobreturno = OLD.sobreturno AND NOT (OLD.estado::text = ANY (inactivos)) THEN
      RETURN NEW;
    END IF;
  END IF;
  IF NOT NEW.sobreturno THEN
    PERFORM pg_advisory_xact_lock(7001, NEW.profesional_id);
    IF EXISTS (SELECT 1 FROM turnos t WHERE t.profesional_id = NEW.profesional_id AND t.id IS DISTINCT FROM NEW.id AND NOT t.sobreturno
        AND NOT (t.estado::text = ANY (inactivos)) AND t.inicio < fin AND t.inicio + t.duracion * interval '1 minute' > NEW.inicio) THEN
      RAISE EXCEPTION 'CRUCE_PROFESIONAL: el profesional ya tiene una cita en ese horario.';
    END IF;
  END IF;
  IF NEW.sala_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(7002, NEW.sala_id);
    IF EXISTS (SELECT 1 FROM turnos t WHERE t.sala_id = NEW.sala_id AND t.id IS DISTINCT FROM NEW.id
        AND NOT (t.estado::text = ANY (inactivos)) AND t.inicio < fin AND t.inicio + t.duracion * interval '1 minute' > NEW.inicio) THEN
      RAISE EXCEPTION 'CRUCE_SALA: la sala ya está ocupada en ese horario.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER turnos_sin_cruces BEFORE INSERT OR UPDATE ON "turnos" FOR EACH ROW EXECUTE FUNCTION impedir_cruce_turnos();
--> statement-breakpoint
-- ═════════ Datos ═════════
UPDATE "wa_reglas" SET categoria = CASE WHEN nombre = 'Horarios' THEN 'horarios' ELSE 'general' END, validada_en = now();
--> statement-breakpoint
INSERT INTO "uso_servicios_terceros" (fecha, servicio, modulo, operacion, modelo, tokens_entrada, tokens_salida, segundos, costo_usd, usuario_id, paciente_id)
SELECT fecha, CASE WHEN segundos > 0 THEN 'stt' ELSE 'llm' END, 'historia', tipo, modelo, tokens_entrada, tokens_salida, segundos, costo_usd, usuario_id, paciente_id FROM ia_uso;
--> statement-breakpoint
INSERT INTO "cie10" (codigo, nombre, busqueda) VALUES
('I10', 'Hipertensión esencial (primaria)', 'i10 hipertension esencial (primaria)'),
('E11.9', 'Diabetes mellitus tipo 2 sin complicaciones', 'e11.9 diabetes mellitus tipo 2 sin complicaciones'),
('E78.5', 'Hiperlipidemia, no especificada', 'e78.5 hiperlipidemia, no especificada'),
('E66.9', 'Obesidad, no especificada', 'e66.9 obesidad, no especificada'),
('E03.9', 'Hipotiroidismo, no especificado', 'e03.9 hipotiroidismo, no especificado'),
('E55.9', 'Deficiencia de vitamina D, no especificada', 'e55.9 deficiencia de vitamina d, no especificada'),
('D50.9', 'Anemia por deficiencia de hierro, sin otra especificación', 'd50.9 anemia por deficiencia de hierro, sin otra especificacion'),
('J00', 'Rinofaringitis aguda (resfriado común)', 'j00 rinofaringitis aguda (resfriado comun)'),
('J02.9', 'Faringitis aguda, no especificada', 'j02.9 faringitis aguda, no especificada'),
('J03.9', 'Amigdalitis aguda, no especificada', 'j03.9 amigdalitis aguda, no especificada'),
('J06.9', 'Infección aguda de las vías respiratorias superiores, no especificada', 'j06.9 infeccion aguda de las vias respiratorias superiores, no especificada'),
('J20.9', 'Bronquitis aguda, no especificada', 'j20.9 bronquitis aguda, no especificada'),
('J18.9', 'Neumonía, no especificada', 'j18.9 neumonia, no especificada'),
('J30.4', 'Rinitis alérgica, no especificada', 'j30.4 rinitis alergica, no especificada'),
('J45.9', 'Asma, no especificada', 'j45.9 asma, no especificada'),
('J44.9', 'Enfermedad pulmonar obstructiva crónica, no especificada', 'j44.9 enfermedad pulmonar obstructiva cronica, no especificada'),
('A09', 'Diarrea y gastroenteritis de presunto origen infeccioso', 'a09 diarrea y gastroenteritis de presunto origen infeccioso'),
('K29.7', 'Gastritis, no especificada', 'k29.7 gastritis, no especificada'),
('K21.9', 'Enfermedad del reflujo gastroesofágico sin esofagitis', 'k21.9 enfermedad del reflujo gastroesofagico sin esofagitis'),
('K30', 'Dispepsia', 'k30 dispepsia'),
('K59.0', 'Estreñimiento', 'k59.0 estrenimiento'),
('R10.4', 'Otros dolores abdominales y los no especificados', 'r10.4 otros dolores abdominales y los no especificados'),
('R51', 'Cefalea', 'r51 cefalea'),
('G43.9', 'Migraña, no especificada', 'g43.9 migrana, no especificada'),
('R50.9', 'Fiebre, no especificada', 'r50.9 fiebre, no especificada'),
('R05', 'Tos', 'r05 tos'),
('R07.4', 'Dolor en el pecho, no especificado', 'r07.4 dolor en el pecho, no especificado'),
('R42', 'Mareo y desvanecimiento', 'r42 mareo y desvanecimiento'),
('R11', 'Náusea y vómito', 'r11 nausea y vomito'),
('R53', 'Malestar y fatiga', 'r53 malestar y fatiga'),
('M54.5', 'Lumbago no especificado (dolor lumbar bajo)', 'm54.5 lumbago no especificado (dolor lumbar bajo)'),
('M54.2', 'Cervicalgia', 'm54.2 cervicalgia'),
('M25.5', 'Dolor en articulación', 'm25.5 dolor en articulacion'),
('M79.1', 'Mialgia', 'm79.1 mialgia'),
('M17.9', 'Gonartrosis, no especificada', 'm17.9 gonartrosis, no especificada'),
('M19.9', 'Artrosis, no especificada', 'm19.9 artrosis, no especificada'),
('S93.4', 'Esguince y torcedura del tobillo', 's93.4 esguince y torcedura del tobillo'),
('N39.0', 'Infección de vías urinarias, sitio no especificado', 'n39.0 infeccion de vias urinarias, sitio no especificado'),
('N76.0', 'Vaginitis aguda', 'n76.0 vaginitis aguda'),
('N92.6', 'Menstruación irregular, no especificada', 'n92.6 menstruacion irregular, no especificada'),
('N40', 'Hiperplasia de la próstata', 'n40 hiperplasia de la prostata'),
('F41.9', 'Trastorno de ansiedad, no especificado', 'f41.9 trastorno de ansiedad, no especificado'),
('F32.9', 'Episodio depresivo, no especificado', 'f32.9 episodio depresivo, no especificado'),
('F51.0', 'Insomnio no orgánico', 'f51.0 insomnio no organico'),
('L20.9', 'Dermatitis atópica, no especificada', 'l20.9 dermatitis atopica, no especificada'),
('L30.9', 'Dermatitis, no especificada', 'l30.9 dermatitis, no especificada'),
('L70.0', 'Acné vulgar', 'l70.0 acne vulgar'),
('B35.9', 'Dermatofitosis, no especificada', 'b35.9 dermatofitosis, no especificada'),
('H10.9', 'Conjuntivitis, no especificada', 'h10.9 conjuntivitis, no especificada'),
('H66.9', 'Otitis media, no especificada', 'h66.9 otitis media, no especificada'),
('H60.9', 'Otitis externa, no especificada', 'h60.9 otitis externa, no especificada'),
('H52.1', 'Miopía', 'h52.1 miopia'),
('H52.2', 'Astigmatismo', 'h52.2 astigmatismo'),
('H52.4', 'Presbicia', 'h52.4 presbicia'),
('I83.9', 'Várices de miembros inferiores sin úlcera ni inflamación', 'i83.9 varices de miembros inferiores sin ulcera ni inflamacion'),
('K02.9', 'Caries dental, no especificada', 'k02.9 caries dental, no especificada'),
('K05.1', 'Gingivitis crónica', 'k05.1 gingivitis cronica'),
('K04.0', 'Pulpitis', 'k04.0 pulpitis'),
('Z00.0', 'Examen médico general', 'z00.0 examen medico general'),
('Z00.1', 'Control de salud de rutina del niño', 'z00.1 control de salud de rutina del nino'),
('Z01.4', 'Examen ginecológico (general) (de rutina)', 'z01.4 examen ginecologico (general) (de rutina)'),
('Z30.0', 'Asesoramiento y consejo general sobre anticoncepción', 'z30.0 asesoramiento y consejo general sobre anticoncepcion'),
('Z34.9', 'Supervisión de embarazo normal, no especificada', 'z34.9 supervision de embarazo normal, no especificada'),
('Z76.0', 'Emisión de prescripción repetida', 'z76.0 emision de prescripcion repetida'),
('L70.9', 'Acné, no especificado', 'l70.9 acne, no especificado'),
('L71.9', 'Rosácea, no especificada', 'l71.9 rosacea, no especificada'),
('L81.1', 'Cloasma (melasma)', 'l81.1 cloasma (melasma)'),
('L81.0', 'Hiperpigmentación postinflamatoria', 'l81.0 hiperpigmentacion postinflamatoria'),
('L81.4', 'Otros tipos de hiperpigmentación melanodérmica', 'l81.4 otros tipos de hiperpigmentacion melanodermica'),
('L80', 'Vitíligo', 'l80 vitiligo'),
('L40.0', 'Psoriasis vulgar', 'l40.0 psoriasis vulgar'),
('L40.9', 'Psoriasis, no especificada', 'l40.9 psoriasis, no especificada'),
('L21.9', 'Dermatitis seborreica, no especificada', 'l21.9 dermatitis seborreica, no especificada'),
('L23.9', 'Dermatitis alérgica de contacto, de causa no especificada', 'l23.9 dermatitis alergica de contacto, de causa no especificada'),
('L25.9', 'Dermatitis de contacto, forma y causa no especificadas', 'l25.9 dermatitis de contacto, forma y causa no especificadas'),
('L50.9', 'Urticaria, no especificada', 'l50.9 urticaria, no especificada'),
('L57.0', 'Queratosis actínica', 'l57.0 queratosis actinica'),
('L82', 'Queratosis seborreica', 'l82 queratosis seborreica'),
('L63.9', 'Alopecia areata, no especificada', 'l63.9 alopecia areata, no especificada'),
('L64.9', 'Alopecia androgénica, no especificada', 'l64.9 alopecia androgenica, no especificada'),
('L65.0', 'Pérdida capilar telógena (efluvio telógeno)', 'l65.0 perdida capilar telogena (efluvio telogeno)'),
('L68.0', 'Hirsutismo', 'l68.0 hirsutismo'),
('L72.0', 'Quiste epidérmico', 'l72.0 quiste epidermico'),
('L73.2', 'Hidradenitis supurativa', 'l73.2 hidradenitis supurativa'),
('L90.5', 'Fibrosis y afecciones cicatriciales de la piel', 'l90.5 fibrosis y afecciones cicatriciales de la piel'),
('L91.0', 'Cicatriz queloide', 'l91.0 cicatriz queloide'),
('L98.8', 'Otros trastornos especificados de la piel y del tejido subcutáneo', 'l98.8 otros trastornos especificados de la piel y del tejido subcutaneo'),
('L03.9', 'Celulitis de sitio no especificado', 'l03.9 celulitis de sitio no especificado'),
('L01.0', 'Impétigo (cualquier sitio anatómico)', 'l01.0 impetigo (cualquier sitio anatomico)'),
('B07', 'Verrugas víricas', 'b07 verrugas viricas'),
('B08.1', 'Molusco contagioso', 'b08.1 molusco contagioso'),
('B36.0', 'Pitiriasis versicolor', 'b36.0 pitiriasis versicolor'),
('B35.1', 'Tiña de las uñas', 'b35.1 tina de las unas'),
('B00.9', 'Infección debida al virus del herpes, no especificada', 'b00.9 infeccion debida al virus del herpes, no especificada'),
('B02.9', 'Herpes zóster sin complicaciones', 'b02.9 herpes zoster sin complicaciones'),
('B86', 'Escabiosis', 'b86 escabiosis'),
('C44.9', 'Tumor maligno de la piel, sitio no especificado', 'c44.9 tumor maligno de la piel, sitio no especificado'),
('C44.3', 'Tumor maligno de la piel de otras partes y de las no especificadas de la cara', 'c44.3 tumor maligno de la piel de otras partes y de las no especificadas de la cara'),
('C43.9', 'Melanoma maligno de piel, sitio no especificado', 'c43.9 melanoma maligno de piel, sitio no especificado'),
('D22.9', 'Nevo melanocítico, sitio no especificado', 'd22.9 nevo melanocitico, sitio no especificado'),
('D23.9', 'Tumor benigno de la piel, sitio no especificado', 'd23.9 tumor benigno de la piel, sitio no especificado'),
('D48.5', 'Tumor de comportamiento incierto o desconocido de la piel', 'd48.5 tumor de comportamiento incierto o desconocido de la piel'),
('Z41.1', 'Otra cirugía plástica por razones estéticas', 'z41.1 otra cirugia plastica por razones esteticas'),
('Z09.9', 'Examen de seguimiento consecutivo a tratamiento no especificado', 'z09.9 examen de seguimiento consecutivo a tratamiento no especificado'),
('R21', 'Salpullido y otras erupciones cutáneas no especificadas', 'r21 salpullido y otras erupciones cutaneas no especificadas'),
('L29.9', 'Prurito, no especificado', 'l29.9 prurito, no especificado'),
('L85.3', 'Xerosis del cutis', 'l85.3 xerosis del cutis'),
('L60.0', 'Uña encarnada', 'l60.0 una encarnada')
ON CONFLICT DO NOTHING;

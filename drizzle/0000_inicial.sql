CREATE TYPE "public"."estado_pago" AS ENUM('pagado', 'pendiente', 'anulado');--> statement-breakpoint
CREATE TYPE "public"."estado_turno" AS ENUM('pendiente', 'confirmado', 'en_sala', 'atendido', 'ausente', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."metodo_pago" AS ENUM('efectivo', 'tarjeta', 'transferencia', 'seguro');--> statement-breakpoint
CREATE TABLE "consultas" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"profesional_id" integer NOT NULL,
	"turno_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"motivo" varchar(200) NOT NULL,
	"anamnesis" text,
	"examen_fisico" text,
	"diagnostico" varchar(200),
	"codigo_cie10" varchar(10),
	"tratamiento" text,
	"receta" text,
	"presion_sistolica" integer,
	"presion_diastolica" integer,
	"frecuencia_cardiaca" integer,
	"temperatura" numeric(4, 1),
	"saturacion" integer,
	"peso" numeric(5, 1),
	"talla" integer
);
--> statement-breakpoint
CREATE TABLE "pacientes" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombres" varchar(80) NOT NULL,
	"apellidos" varchar(80) NOT NULL,
	"tipo_documento" varchar(10) DEFAULT 'CC' NOT NULL,
	"documento" varchar(30) NOT NULL,
	"fecha_nacimiento" date,
	"sexo" varchar(1),
	"telefono" varchar(30),
	"email" varchar(120),
	"direccion" varchar(200),
	"aseguradora" varchar(80),
	"numero_afiliado" varchar(40),
	"grupo_sanguineo" varchar(4),
	"alergias" text,
	"antecedentes" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pacientes_documento_unique" UNIQUE("documento")
);
--> statement-breakpoint
CREATE TABLE "pagos" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"turno_id" integer,
	"concepto" varchar(160) NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"metodo" "metodo_pago" DEFAULT 'efectivo' NOT NULL,
	"estado" "estado_pago" DEFAULT 'pendiente' NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profesionales" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(120) NOT NULL,
	"especialidad" varchar(80) NOT NULL,
	"registro" varchar(40),
	"email" varchar(120),
	"telefono" varchar(30),
	"duracion_turno" integer DEFAULT 30 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turnos" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"profesional_id" integer NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"duracion" integer DEFAULT 30 NOT NULL,
	"motivo" varchar(200),
	"estado" "estado_turno" DEFAULT 'pendiente' NOT NULL,
	"notas" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consultas_paciente_fecha_idx" ON "consultas" USING btree ("paciente_id","fecha");--> statement-breakpoint
CREATE INDEX "pacientes_apellidos_idx" ON "pacientes" USING btree ("apellidos");--> statement-breakpoint
CREATE INDEX "pagos_fecha_idx" ON "pagos" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "turnos_inicio_idx" ON "turnos" USING btree ("inicio");--> statement-breakpoint
CREATE INDEX "turnos_profesional_inicio_idx" ON "turnos" USING btree ("profesional_id","inicio");--> statement-breakpoint
CREATE INDEX "turnos_paciente_idx" ON "turnos" USING btree ("paciente_id");
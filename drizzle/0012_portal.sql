CREATE TYPE "public"."canal_recordatorio" AS ENUM('email', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."estado_recordatorio" AS ENUM('pendiente', 'enviado', 'fallido', 'cancelado');--> statement-breakpoint
CREATE TABLE "consentimientos" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(30) NOT NULL,
	"version" varchar(20) NOT NULL,
	"aceptado" boolean NOT NULL,
	"canal" varchar(12) NOT NULL,
	"ip" varchar(64),
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recordatorios" (
	"id" serial PRIMARY KEY NOT NULL,
	"turno_id" integer NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"canal" "canal_recordatorio" NOT NULL,
	"destino" varchar(160) NOT NULL,
	"programado_para" timestamp with time zone NOT NULL,
	"estado" "estado_recordatorio" DEFAULT 'pendiente' NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"enviado_en" timestamp with time zone,
	"mensaje" text,
	"error" text
);
--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "canal_recordatorio" "canal_recordatorio";--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "origen" varchar(12) DEFAULT 'recepcion' NOT NULL;--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "codigo" varchar(32);--> statement-breakpoint
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recordatorios" ADD CONSTRAINT "recordatorios_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consentimientos_paciente_idx" ON "consentimientos" USING btree ("paciente_id","tipo");--> statement-breakpoint
CREATE INDEX "consentimientos_ip_fecha_idx" ON "consentimientos" USING btree ("ip","fecha");--> statement-breakpoint
CREATE INDEX "recordatorios_pendientes_idx" ON "recordatorios" USING btree ("estado","programado_para");--> statement-breakpoint
CREATE UNIQUE INDEX "recordatorios_turno_tipo_idx" ON "recordatorios" USING btree ("turno_id","tipo");--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_codigo_unique" UNIQUE("codigo");--> statement-breakpoint
-- Cada turno existente recibe su código secreto (128 bits aleatorios).
UPDATE "turnos" SET "codigo" = replace(gen_random_uuid()::text, '-', '') WHERE "codigo" IS NULL;

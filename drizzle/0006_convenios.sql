CREATE TYPE "public"."tipo_aseguradora" AS ENUM('eps', 'prepagada', 'poliza', 'otro');--> statement-breakpoint
CREATE TABLE "aseguradoras" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"nit" varchar(30),
	"tipo" "tipo_aseguradora" DEFAULT 'eps' NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "aseguradoras_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "planes" (
	"id" serial PRIMARY KEY NOT NULL,
	"aseguradora_id" integer NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"copago_fijo" numeric(12, 2) DEFAULT '0' NOT NULL,
	"copago_porcentaje" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "servicios" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" varchar(20) NOT NULL,
	"nombre" varchar(160) NOT NULL,
	"especialidad_id" integer,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "servicios_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "tarifas" (
	"id" serial PRIMARY KEY NOT NULL,
	"servicio_id" integer NOT NULL,
	"plan_id" integer,
	"precio" numeric(12, 2) NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date
);
--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "plan_id" integer;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "aseguradora_id" integer;--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "servicio_id" integer;--> statement-breakpoint
ALTER TABLE "planes" ADD CONSTRAINT "planes_aseguradora_id_aseguradoras_id_fk" FOREIGN KEY ("aseguradora_id") REFERENCES "public"."aseguradoras"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_especialidad_id_especialidades_id_fk" FOREIGN KEY ("especialidad_id") REFERENCES "public"."especialidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarifas" ADD CONSTRAINT "tarifas_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarifas" ADD CONSTRAINT "tarifas_plan_id_planes_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."planes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planes_aseguradora_nombre_idx" ON "planes" USING btree ("aseguradora_id","nombre");--> statement-breakpoint
CREATE INDEX "tarifas_servicio_plan_idx" ON "tarifas" USING btree ("servicio_id","plan_id","vigente_desde");--> statement-breakpoint
ALTER TABLE "pacientes" ADD CONSTRAINT "pacientes_plan_id_planes_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."planes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_aseguradora_id_aseguradoras_id_fk" FOREIGN KEY ("aseguradora_id") REFERENCES "public"."aseguradoras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- Backfill: cada texto de "aseguradora" de los pacientes pasa a ser una aseguradora con un plan "General".
INSERT INTO "aseguradoras" ("nombre", "tipo")
SELECT DISTINCT trim("aseguradora"),
  CASE WHEN "aseguradora" ILIKE '%prepagad%' THEN 'prepagada'::tipo_aseguradora ELSE 'eps'::tipo_aseguradora END
FROM "pacientes"
WHERE "aseguradora" IS NOT NULL AND trim("aseguradora") <> '' AND lower(trim("aseguradora")) <> 'particular'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "planes" ("aseguradora_id", "nombre") SELECT "id", 'General' FROM "aseguradoras" ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "pacientes" p SET "plan_id" = pl."id"
FROM "aseguradoras" a JOIN "planes" pl ON pl."aseguradora_id" = a."id" AND pl."nombre" = 'General'
WHERE a."nombre" = trim(p."aseguradora");
ALTER TYPE "public"."rol_usuario" ADD VALUE 'contador';--> statement-breakpoint
CREATE TABLE "especialidades" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "especialidades_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "organizacion" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(120) NOT NULL,
	"nit" varchar(30),
	"telefono" varchar(30),
	"email" varchar(120),
	"direccion" varchar(200)
);
--> statement-breakpoint
CREATE TABLE "profesional_sedes" (
	"profesional_id" integer NOT NULL,
	"sede_id" integer NOT NULL,
	CONSTRAINT "profesional_sedes_profesional_id_sede_id_pk" PRIMARY KEY("profesional_id","sede_id")
);
--> statement-breakpoint
CREATE TABLE "sedes" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"direccion" varchar(200),
	"telefono" varchar(30),
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sedes_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "usuario_sedes" (
	"usuario_id" integer NOT NULL,
	"sede_id" integer NOT NULL,
	CONSTRAINT "usuario_sedes_usuario_id_sede_id_pk" PRIMARY KEY("usuario_id","sede_id")
);
--> statement-breakpoint
ALTER TABLE "profesionales" ALTER COLUMN "especialidad" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "sede_id" integer;--> statement-breakpoint
ALTER TABLE "profesionales" ADD COLUMN "especialidad_id" integer;--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "sede_id" integer;--> statement-breakpoint
-- Datos existentes: todo pasa a una "Sede principal" y el texto de especialidad se vuelve catálogo.
INSERT INTO "organizacion" ("nombre") VALUES ('Mi clínica');--> statement-breakpoint
INSERT INTO "sedes" ("nombre") VALUES ('Sede principal');--> statement-breakpoint
INSERT INTO "especialidades" ("nombre") SELECT DISTINCT "especialidad" FROM "profesionales" WHERE "especialidad" IS NOT NULL;--> statement-breakpoint
UPDATE "profesionales" p SET "especialidad_id" = e."id" FROM "especialidades" e WHERE e."nombre" = p."especialidad";--> statement-breakpoint
UPDATE "turnos" SET "sede_id" = (SELECT min("id") FROM "sedes");--> statement-breakpoint
UPDATE "pagos" SET "sede_id" = (SELECT min("id") FROM "sedes");--> statement-breakpoint
INSERT INTO "profesional_sedes" SELECT "id", (SELECT min("id") FROM "sedes") FROM "profesionales";--> statement-breakpoint
INSERT INTO "usuario_sedes" SELECT "id", (SELECT min("id") FROM "sedes") FROM "usuarios" WHERE "rol" <> 'admin';--> statement-breakpoint
ALTER TABLE "turnos" ALTER COLUMN "sede_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pagos" ALTER COLUMN "sede_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "profesionales" ALTER COLUMN "especialidad_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "profesional_sedes" ADD CONSTRAINT "profesional_sedes_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profesional_sedes" ADD CONSTRAINT "profesional_sedes_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_sedes" ADD CONSTRAINT "usuario_sedes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_sedes" ADD CONSTRAINT "usuario_sedes_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_especialidad_id_especialidades_id_fk" FOREIGN KEY ("especialidad_id") REFERENCES "public"."especialidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pagos_sede_fecha_idx" ON "pagos" USING btree ("sede_id","fecha");--> statement-breakpoint
CREATE INDEX "turnos_sede_inicio_idx" ON "turnos" USING btree ("sede_id","inicio");
CREATE TYPE "public"."tipo_bloqueo" AS ENUM('feriado', 'cierre_sede', 'licencia');--> statement-breakpoint
CREATE TABLE "bloqueos" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" "tipo_bloqueo" NOT NULL,
	"desde" date NOT NULL,
	"hasta" date NOT NULL,
	"sede_id" integer,
	"profesional_id" integer,
	"motivo" varchar(160) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "horarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"profesional_id" integer NOT NULL,
	"sede_id" integer NOT NULL,
	"dia_semana" integer NOT NULL,
	"hora_inicio" varchar(5) NOT NULL,
	"hora_fin" varchar(5) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profesionales" ADD COLUMN "max_sobreturnos" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "sobreturno" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horarios" ADD CONSTRAINT "horarios_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horarios" ADD CONSTRAINT "horarios_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bloqueos_rango_idx" ON "bloqueos" USING btree ("desde","hasta");--> statement-breakpoint
CREATE INDEX "horarios_profesional_dia_idx" ON "horarios" USING btree ("profesional_id","dia_semana");--> statement-breakpoint
-- Profesionales existentes: horario por defecto en su primera sede, lunes a viernes 08–12 y 14–18, sábado 08–12.
INSERT INTO "horarios" ("profesional_id", "sede_id", "dia_semana", "hora_inicio", "hora_fin")
SELECT ps."profesional_id", min(ps."sede_id"), d.dia, b.ini, b.fin
FROM "profesional_sedes" ps
CROSS JOIN generate_series(1, 6) AS d(dia)
CROSS JOIN (VALUES ('08:00', '12:00'), ('14:00', '18:00')) AS b(ini, fin)
WHERE d.dia < 6 OR b.ini = '08:00'
GROUP BY ps."profesional_id", d.dia, b.ini, b.fin;

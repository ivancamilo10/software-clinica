CREATE TABLE "avisos_cita" (
	"id" serial PRIMARY KEY NOT NULL,
	"turno_id" integer NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(10) NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"enviado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "volver_dias" integer;--> statement-breakpoint
ALTER TABLE "avisos_cita" ADD CONSTRAINT "avisos_cita_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avisos_cita" ADD CONSTRAINT "avisos_cita_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "avisos_cita_turno_tipo" ON "avisos_cita" USING btree ("turno_id","tipo");--> statement-breakpoint
CREATE INDEX "avisos_cita_paciente" ON "avisos_cita" USING btree ("paciente_id","tipo","enviado_en");--> statement-breakpoint
ALTER TABLE "avisos_cita" ENABLE ROW LEVEL SECURITY;

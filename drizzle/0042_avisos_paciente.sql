CREATE TABLE "avisos_paciente" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(16) NOT NULL,
	"referencia" varchar(40) NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"enviado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "avisos_paciente" ADD CONSTRAINT "avisos_paciente_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "avisos_paciente_unico" ON "avisos_paciente" USING btree ("tipo","referencia");--> statement-breakpoint
CREATE INDEX "avisos_paciente_idx" ON "avisos_paciente" USING btree ("paciente_id","enviado_en");--> statement-breakpoint
ALTER TABLE "avisos_paciente" ENABLE ROW LEVEL SECURITY;

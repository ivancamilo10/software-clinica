CREATE TABLE "aplicacion_anulaciones" (
	"aplicacion_id" integer PRIMARY KEY NOT NULL,
	"motivo" varchar(300) NOT NULL,
	"autor" varchar(120) NOT NULL,
	"anulada_por" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aplicaciones_faciales" (
	"id" serial PRIMARY KEY NOT NULL,
	"clave" varchar(36) NOT NULL,
	"paciente_id" integer NOT NULL,
	"profesional_id" integer NOT NULL,
	"registrada_por" integer NOT NULL,
	"autor_nombre" varchar(120) NOT NULL,
	"autor_registro" varchar(40) NOT NULL,
	"fecha" timestamp with time zone NOT NULL,
	"contenido" text NOT NULL,
	"huella" varchar(64) NOT NULL,
	CONSTRAINT "aplicaciones_faciales_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
CREATE TABLE "retoques" (
	"id" serial PRIMARY KEY NOT NULL,
	"aplicacion_id" integer NOT NULL,
	"paciente_id" integer NOT NULL,
	"fecha" date NOT NULL,
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"avisado_en" timestamp with time zone,
	"simulado" boolean DEFAULT false NOT NULL,
	CONSTRAINT "retoques_aplicacion_id_unique" UNIQUE("aplicacion_id")
);
--> statement-breakpoint
ALTER TABLE "aplicacion_anulaciones" ADD CONSTRAINT "aplicacion_anulaciones_aplicacion_id_aplicaciones_faciales_id_fk" FOREIGN KEY ("aplicacion_id") REFERENCES "public"."aplicaciones_faciales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicacion_anulaciones" ADD CONSTRAINT "aplicacion_anulaciones_anulada_por_usuarios_id_fk" FOREIGN KEY ("anulada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicaciones_faciales" ADD CONSTRAINT "aplicaciones_faciales_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicaciones_faciales" ADD CONSTRAINT "aplicaciones_faciales_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicaciones_faciales" ADD CONSTRAINT "aplicaciones_faciales_registrada_por_usuarios_id_fk" FOREIGN KEY ("registrada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retoques" ADD CONSTRAINT "retoques_aplicacion_id_aplicaciones_faciales_id_fk" FOREIGN KEY ("aplicacion_id") REFERENCES "public"."aplicaciones_faciales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retoques" ADD CONSTRAINT "retoques_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aplicaciones_paciente_idx" ON "aplicaciones_faciales" USING btree ("paciente_id","fecha");--> statement-breakpoint
CREATE INDEX "retoques_fecha_idx" ON "retoques" USING btree ("estado","fecha");--> statement-breakpoint
CREATE INDEX "retoques_paciente_idx" ON "retoques" USING btree ("paciente_id");
--> statement-breakpoint
ALTER TABLE "aplicaciones_faciales" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "aplicacion_anulaciones" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "retoques" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TRIGGER aplicaciones_faciales_inmodificables BEFORE UPDATE OR DELETE ON "aplicaciones_faciales" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
CREATE TRIGGER aplicacion_anulaciones_inmodificables BEFORE UPDATE OR DELETE ON "aplicacion_anulaciones" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();

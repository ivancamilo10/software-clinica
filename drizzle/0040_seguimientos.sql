CREATE TABLE "seguimientos" (
	"id" serial PRIMARY KEY NOT NULL,
	"turno_id" integer NOT NULL,
	"paciente_id" integer NOT NULL,
	"dia" integer NOT NULL,
	"estado" varchar(15) NOT NULL,
	"nota" varchar(500),
	"escrito_en" timestamp with time zone DEFAULT now() NOT NULL,
	"respondido_en" timestamp with time zone,
	"registrado_por" integer,
	"revision" varchar(500),
	"revisado_en" timestamp with time zone,
	"revisado_por" varchar(120)
);
--> statement-breakpoint
ALTER TABLE "servicios" ADD COLUMN "seguimiento_dias" varchar(40);--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seguimientos_turno_dia" ON "seguimientos" USING btree ("turno_id","dia");--> statement-breakpoint
CREATE INDEX "seguimientos_estado" ON "seguimientos" USING btree ("estado","escrito_en");--> statement-breakpoint
ALTER TABLE "seguimientos" ENABLE ROW LEVEL SECURITY;

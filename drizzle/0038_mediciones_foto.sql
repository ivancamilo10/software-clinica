CREATE TABLE "mediciones_foto" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"antes_id" integer NOT NULL,
	"despues_id" integer NOT NULL,
	"modo" varchar(10) NOT NULL,
	"zonas" jsonb NOT NULL,
	"area_antes" double precision NOT NULL,
	"area_despues" double precision NOT NULL,
	"tono_antes" double precision NOT NULL,
	"tono_despues" double precision NOT NULL,
	"cambio" double precision NOT NULL,
	"avisos" jsonb NOT NULL,
	"nota" varchar(500),
	"autor" varchar(120) NOT NULL,
	"registrado_por" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"anulada_en" timestamp with time zone,
	"anulada_por" varchar(120),
	"motivo_anulacion" varchar(300)
);
--> statement-breakpoint
ALTER TABLE "mediciones_foto" ADD CONSTRAINT "mediciones_foto_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mediciones_foto" ADD CONSTRAINT "mediciones_foto_antes_id_fotos_paciente_id_fk" FOREIGN KEY ("antes_id") REFERENCES "public"."fotos_paciente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mediciones_foto" ADD CONSTRAINT "mediciones_foto_despues_id_fotos_paciente_id_fk" FOREIGN KEY ("despues_id") REFERENCES "public"."fotos_paciente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mediciones_foto" ADD CONSTRAINT "mediciones_foto_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mediciones_foto_paciente" ON "mediciones_foto" USING btree ("paciente_id","fecha");--> statement-breakpoint
ALTER TABLE "mediciones_foto" ENABLE ROW LEVEL SECURITY;

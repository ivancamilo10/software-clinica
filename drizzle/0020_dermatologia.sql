ALTER TYPE "public"."accion_auditoria" ADD VALUE 'registro_dermato';--> statement-breakpoint
CREATE TABLE "biopsias" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"lesion_id" integer,
	"tecnica" varchar(20) NOT NULL,
	"sitio" varchar(120) NOT NULL,
	"laboratorio" varchar(120),
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"resultado" text,
	"tomada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"resultado_en" timestamp with time zone,
	"tomada_por" integer
);
--> statement-breakpoint
CREATE TABLE "lesion_seguimientos" (
	"id" serial PRIMARY KEY NOT NULL,
	"lesion_id" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"tamano_mm" numeric(6, 1),
	"nota" text NOT NULL,
	"foto_id" integer,
	"registrado_por" integer
);
--> statement-breakpoint
CREATE TABLE "lesiones" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"zona" varchar(30) NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"descripcion" text NOT NULL,
	"presuntivo" varchar(160),
	"estado" varchar(12) DEFAULT 'vigilancia' NOT NULL,
	"creada_por" integer,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "biopsias" ADD CONSTRAINT "biopsias_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "biopsias" ADD CONSTRAINT "biopsias_lesion_id_lesiones_id_fk" FOREIGN KEY ("lesion_id") REFERENCES "public"."lesiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "biopsias" ADD CONSTRAINT "biopsias_tomada_por_usuarios_id_fk" FOREIGN KEY ("tomada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesion_seguimientos" ADD CONSTRAINT "lesion_seguimientos_lesion_id_lesiones_id_fk" FOREIGN KEY ("lesion_id") REFERENCES "public"."lesiones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesion_seguimientos" ADD CONSTRAINT "lesion_seguimientos_foto_id_fotos_paciente_id_fk" FOREIGN KEY ("foto_id") REFERENCES "public"."fotos_paciente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesion_seguimientos" ADD CONSTRAINT "lesion_seguimientos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesiones" ADD CONSTRAINT "lesiones_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesiones" ADD CONSTRAINT "lesiones_creada_por_usuarios_id_fk" FOREIGN KEY ("creada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "biopsias_paciente_idx" ON "biopsias" USING btree ("paciente_id","estado");--> statement-breakpoint
CREATE INDEX "lesion_seg_idx" ON "lesion_seguimientos" USING btree ("lesion_id","fecha");--> statement-breakpoint
CREATE INDEX "lesiones_paciente_idx" ON "lesiones" USING btree ("paciente_id");
--> statement-breakpoint
CREATE TRIGGER lesion_seguimientos_inmodificables BEFORE UPDATE OR DELETE ON "lesion_seguimientos" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();

ALTER TYPE "public"."accion_auditoria" ADD VALUE 'guardar_ficha_nutricion' BEFORE 'imprimir_hc';--> statement-breakpoint
CREATE TABLE "fichas_nutricion" (
	"paciente_id" integer PRIMARY KEY NOT NULL,
	"datos" jsonb NOT NULL,
	"actualizado_por" integer,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fichas_nutricion" ADD CONSTRAINT "fichas_nutricion_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fichas_nutricion" ADD CONSTRAINT "fichas_nutricion_actualizado_por_usuarios_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;
CREATE TABLE "packs" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(120) NOT NULL,
	"servicio_id" integer NOT NULL,
	"sesiones" integer NOT NULL,
	"precio" numeric(12, 2) NOT NULL,
	"vigencia_dias" integer DEFAULT 90 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "packs_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "packs_vendidos" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"pack_id" integer NOT NULL,
	"profesional_id" integer,
	"sesiones" integer NOT NULL,
	"precio" numeric(12, 2) NOT NULL,
	"vendido_en" timestamp with time zone DEFAULT now() NOT NULL,
	"vence_en" date NOT NULL,
	"vendido_por" integer,
	"pago_id" integer,
	"anulado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "turnos" ADD COLUMN "pack_vendido_id" integer;--> statement-breakpoint
ALTER TABLE "packs" ADD CONSTRAINT "packs_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packs_vendidos" ADD CONSTRAINT "packs_vendidos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packs_vendidos" ADD CONSTRAINT "packs_vendidos_pack_id_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."packs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packs_vendidos" ADD CONSTRAINT "packs_vendidos_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packs_vendidos" ADD CONSTRAINT "packs_vendidos_vendido_por_usuarios_id_fk" FOREIGN KEY ("vendido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packs_vendidos" ADD CONSTRAINT "packs_vendidos_pago_id_pagos_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pagos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "packs_vendidos_paciente_idx" ON "packs_vendidos" USING btree ("paciente_id");--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_pack_vendido_id_packs_vendidos_id_fk" FOREIGN KEY ("pack_vendido_id") REFERENCES "public"."packs_vendidos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "turnos_pack_idx" ON "turnos" USING btree ("pack_vendido_id");
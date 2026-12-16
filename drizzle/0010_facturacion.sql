CREATE TYPE "public"."estado_factura" AS ENUM('emitida', 'radicada', 'pagada', 'anulada');--> statement-breakpoint
CREATE TABLE "facturas" (
	"id" serial PRIMARY KEY NOT NULL,
	"consecutivo" integer NOT NULL,
	"aseguradora_id" integer NOT NULL,
	"periodo_desde" date NOT NULL,
	"periodo_hasta" date NOT NULL,
	"emitida_en" timestamp with time zone DEFAULT now() NOT NULL,
	"emitida_por" integer,
	"total" numeric(14, 2) NOT NULL,
	"estado" "estado_factura" DEFAULT 'emitida' NOT NULL,
	"radicada_en" date,
	"numero_radicado" varchar(40),
	"pagada_en" date,
	"valor_pagado" numeric(14, 2),
	"glosa" numeric(14, 2),
	"observaciones" text,
	CONSTRAINT "facturas_consecutivo_unique" UNIQUE("consecutivo")
);
--> statement-breakpoint
CREATE TABLE "honorarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"profesional_id" integer NOT NULL,
	"mes" varchar(7) NOT NULL,
	"atenciones" integer NOT NULL,
	"base" numeric(14, 2) NOT NULL,
	"porcentaje" integer NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"liquidado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"liquidado_por" integer,
	"egreso_id" integer
);
--> statement-breakpoint
ALTER TABLE "organizacion" ADD COLUMN "codigo_prestador" varchar(20);--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "factura_id" integer;--> statement-breakpoint
ALTER TABLE "profesionales" ADD COLUMN "porcentaje_honorario" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_aseguradora_id_aseguradoras_id_fk" FOREIGN KEY ("aseguradora_id") REFERENCES "public"."aseguradoras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_emitida_por_usuarios_id_fk" FOREIGN KEY ("emitida_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "honorarios" ADD CONSTRAINT "honorarios_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "honorarios" ADD CONSTRAINT "honorarios_liquidado_por_usuarios_id_fk" FOREIGN KEY ("liquidado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "honorarios" ADD CONSTRAINT "honorarios_egreso_id_egresos_id_fk" FOREIGN KEY ("egreso_id") REFERENCES "public"."egresos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "facturas_aseguradora_idx" ON "facturas" USING btree ("aseguradora_id","emitida_en");--> statement-breakpoint
CREATE UNIQUE INDEX "honorarios_profesional_mes_idx" ON "honorarios" USING btree ("profesional_id","mes");--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_factura_id_facturas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas"("id") ON DELETE no action ON UPDATE no action;
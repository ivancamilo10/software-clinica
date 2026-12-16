CREATE TYPE "public"."categoria_egreso" AS ENUM('insumos', 'servicios', 'arriendo', 'nomina', 'honorarios', 'mantenimiento', 'impuestos', 'otros');--> statement-breakpoint
CREATE TABLE "cajas" (
	"id" serial PRIMARY KEY NOT NULL,
	"sede_id" integer NOT NULL,
	"abierta_por" integer NOT NULL,
	"abierta_en" timestamp with time zone DEFAULT now() NOT NULL,
	"monto_inicial" numeric(12, 2) NOT NULL,
	"cerrada_por" integer,
	"cerrada_en" timestamp with time zone,
	"efectivo_esperado" numeric(12, 2),
	"efectivo_contado" numeric(12, 2),
	"conteo" text,
	"observaciones" text
);
--> statement-breakpoint
CREATE TABLE "egresos" (
	"id" serial PRIMARY KEY NOT NULL,
	"sede_id" integer NOT NULL,
	"caja_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"categoria" "categoria_egreso" NOT NULL,
	"concepto" varchar(160) NOT NULL,
	"proveedor" varchar(120),
	"monto" numeric(12, 2) NOT NULL,
	"metodo" "metodo_pago" DEFAULT 'efectivo' NOT NULL,
	"anulado" boolean DEFAULT false NOT NULL,
	"registrado_por" integer
);
--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "caja_id" integer;--> statement-breakpoint
ALTER TABLE "cajas" ADD CONSTRAINT "cajas_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cajas" ADD CONSTRAINT "cajas_abierta_por_usuarios_id_fk" FOREIGN KEY ("abierta_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cajas" ADD CONSTRAINT "cajas_cerrada_por_usuarios_id_fk" FOREIGN KEY ("cerrada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "egresos" ADD CONSTRAINT "egresos_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "egresos" ADD CONSTRAINT "egresos_caja_id_cajas_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "egresos" ADD CONSTRAINT "egresos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cajas_una_abierta_por_sede" ON "cajas" USING btree ("sede_id") WHERE "cajas"."cerrada_en" is null;--> statement-breakpoint
CREATE INDEX "cajas_sede_apertura_idx" ON "cajas" USING btree ("sede_id","abierta_en");--> statement-breakpoint
CREATE INDEX "egresos_sede_fecha_idx" ON "egresos" USING btree ("sede_id","fecha");--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_caja_id_cajas_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas"("id") ON DELETE no action ON UPDATE no action;
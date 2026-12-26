CREATE TABLE "cajas_anteriores" (
	"id" serial PRIMARY KEY NOT NULL,
	"sede_id" integer NOT NULL,
	"fecha" date NOT NULL,
	"responsable" varchar(120) NOT NULL,
	"abierta_en" timestamp with time zone NOT NULL,
	"cerrada_en" timestamp with time zone,
	"recaudado" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meses_anteriores" (
	"id" serial PRIMARY KEY NOT NULL,
	"sede_id" integer NOT NULL,
	"mes" varchar(7) NOT NULL,
	"ventas" numeric(14, 2),
	"citas" integer DEFAULT 0 NOT NULL,
	"atendidas" integer DEFAULT 0 NOT NULL,
	"llegaron" integer DEFAULT 0 NOT NULL,
	"confirmadas" integer DEFAULT 0 NOT NULL,
	"sin_confirmar" integer DEFAULT 0 NOT NULL,
	"ausentes" integer DEFAULT 0 NOT NULL,
	"suspendidas" integer DEFAULT 0 NOT NULL,
	"eliminadas" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cajas_anteriores" ADD CONSTRAINT "cajas_anteriores_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meses_anteriores" ADD CONSTRAINT "meses_anteriores_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cajas_anteriores_unica" ON "cajas_anteriores" USING btree ("sede_id","fecha","responsable","abierta_en");--> statement-breakpoint
CREATE UNIQUE INDEX "meses_anteriores_unico" ON "meses_anteriores" USING btree ("sede_id","mes");--> statement-breakpoint
ALTER TABLE "cajas_anteriores" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "meses_anteriores" ENABLE ROW LEVEL SECURITY;

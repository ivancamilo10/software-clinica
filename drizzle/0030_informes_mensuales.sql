CREATE TABLE "informes_mensuales" (
	"id" serial PRIMARY KEY NOT NULL,
	"mes" varchar(7) NOT NULL,
	"automatico" boolean DEFAULT false NOT NULL,
	"correos" text[] NOT NULL,
	"estado" varchar(12) DEFAULT 'enviando' NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"intentos" integer DEFAULT 1 NOT NULL,
	"error" text,
	"enviado_por" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "informes_mensuales" ADD CONSTRAINT "informes_mensuales_enviado_por_usuarios_id_fk" FOREIGN KEY ("enviado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "informes_mensuales_auto_mes" ON "informes_mensuales" USING btree ("mes") WHERE "informes_mensuales"."automatico";
--> statement-breakpoint
ALTER TABLE "informes_mensuales" ENABLE ROW LEVEL SECURITY;

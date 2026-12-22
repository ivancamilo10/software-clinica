CREATE TABLE "ia_uso" (
	"id" serial PRIMARY KEY NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"usuario_id" integer,
	"paciente_id" integer,
	"tipo" varchar(20) NOT NULL,
	"modelo" varchar(60) NOT NULL,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_salida" integer DEFAULT 0 NOT NULL,
	"segundos" integer DEFAULT 0 NOT NULL,
	"costo_usd" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ia_uso_fecha_idx" ON "ia_uso" USING btree ("fecha");
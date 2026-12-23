CREATE TABLE "solicitudes_soporte" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"tipo" varchar(12) NOT NULL,
	"pantalla" varchar(60),
	"urgente" boolean DEFAULT false NOT NULL,
	"detalle" text NOT NULL,
	"estado" varchar(12) DEFAULT 'abierta' NOT NULL,
	"respuesta" text,
	"respondida_por" integer,
	"respondida_en" timestamp with time zone,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "solicitudes_soporte" ADD CONSTRAINT "solicitudes_soporte_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_soporte" ADD CONSTRAINT "solicitudes_soporte_respondida_por_usuarios_id_fk" FOREIGN KEY ("respondida_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "solicitudes_soporte_usuario_idx" ON "solicitudes_soporte" USING btree ("usuario_id","creada_en");
--> statement-breakpoint
ALTER TABLE "solicitudes_soporte" ENABLE ROW LEVEL SECURITY;

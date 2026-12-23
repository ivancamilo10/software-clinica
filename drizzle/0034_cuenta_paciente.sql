ALTER TYPE "public"."metodo_pago" ADD VALUE 'saldo';--> statement-breakpoint
CREATE TABLE "movimientos_saldo" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"concepto" varchar(180) NOT NULL,
	"pago_id" integer,
	"tarjeta_id" integer,
	"usuario_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movimientos_saldo_tarjeta_id_unique" UNIQUE("tarjeta_id")
);
--> statement-breakpoint
CREATE TABLE "notas_paciente" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(8) NOT NULL,
	"texto" varchar(300) NOT NULL,
	"para" date,
	"autor_id" integer,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"cerrada_en" timestamp with time zone,
	"cerrada_por" integer
);
--> statement-breakpoint
CREATE TABLE "tarjetas_regalo" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" varchar(12) NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"comprador_id" integer NOT NULL,
	"para" varchar(80) NOT NULL,
	"mensaje" varchar(200),
	"pago_id" integer NOT NULL,
	"vendida_por" integer,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"canjeada_por" integer,
	"canjeada_en" timestamp with time zone,
	"anulada" boolean DEFAULT false NOT NULL,
	CONSTRAINT "tarjetas_regalo_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
ALTER TABLE "movimientos_saldo" ADD CONSTRAINT "movimientos_saldo_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_saldo" ADD CONSTRAINT "movimientos_saldo_pago_id_pagos_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pagos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_saldo" ADD CONSTRAINT "movimientos_saldo_tarjeta_id_tarjetas_regalo_id_fk" FOREIGN KEY ("tarjeta_id") REFERENCES "public"."tarjetas_regalo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_saldo" ADD CONSTRAINT "movimientos_saldo_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_paciente" ADD CONSTRAINT "notas_paciente_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_paciente" ADD CONSTRAINT "notas_paciente_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_paciente" ADD CONSTRAINT "notas_paciente_cerrada_por_usuarios_id_fk" FOREIGN KEY ("cerrada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas_regalo" ADD CONSTRAINT "tarjetas_regalo_comprador_id_pacientes_id_fk" FOREIGN KEY ("comprador_id") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas_regalo" ADD CONSTRAINT "tarjetas_regalo_pago_id_pagos_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pagos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas_regalo" ADD CONSTRAINT "tarjetas_regalo_vendida_por_usuarios_id_fk" FOREIGN KEY ("vendida_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas_regalo" ADD CONSTRAINT "tarjetas_regalo_canjeada_por_pacientes_id_fk" FOREIGN KEY ("canjeada_por") REFERENCES "public"."pacientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "movimientos_saldo_paciente_idx" ON "movimientos_saldo" USING btree ("paciente_id","fecha");--> statement-breakpoint
CREATE INDEX "notas_paciente_idx" ON "notas_paciente" USING btree ("paciente_id","cerrada_en");--> statement-breakpoint
CREATE INDEX "tarjetas_comprador_idx" ON "tarjetas_regalo" USING btree ("comprador_id");--> statement-breakpoint
CREATE INDEX "tarjetas_canje_idx" ON "tarjetas_regalo" USING btree ("canjeada_por");
--> statement-breakpoint
ALTER TABLE "tarjetas_regalo" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "movimientos_saldo" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "notas_paciente" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TRIGGER movimientos_saldo_inmodificables BEFORE UPDATE OR DELETE ON "movimientos_saldo" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();

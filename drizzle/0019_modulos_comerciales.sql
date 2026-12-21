CREATE TABLE "encuestas" (
	"id" serial PRIMARY KEY NOT NULL,
	"turno_id" integer NOT NULL,
	"paciente_id" integer NOT NULL,
	"profesional_id" integer,
	"token" varchar(32) NOT NULL,
	"puntaje" integer,
	"recomendaria" integer,
	"comentario" text,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"respondida_en" timestamp with time zone,
	CONSTRAINT "encuestas_turno_id_unique" UNIQUE("turno_id"),
	CONSTRAINT "encuestas_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "movimientos_inventario" (
	"id" serial PRIMARY KEY NOT NULL,
	"producto_id" integer NOT NULL,
	"sede_id" integer NOT NULL,
	"tipo" varchar(10) NOT NULL,
	"cantidad" integer NOT NULL,
	"precio_unitario" numeric(12, 2),
	"lote" varchar(40),
	"vence_en" date,
	"nota" varchar(200),
	"venta_id" integer,
	"usuario_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_abonos" (
	"id" serial PRIMARY KEY NOT NULL,
	"presupuesto_id" integer NOT NULL,
	"pago_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"presupuesto_id" integer NOT NULL,
	"descripcion" varchar(200) NOT NULL,
	"cantidad" integer DEFAULT 1 NOT NULL,
	"precio_unitario" numeric(12, 2) NOT NULL,
	"servicio_id" integer
);
--> statement-breakpoint
CREATE TABLE "presupuestos" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"profesional_id" integer,
	"titulo" varchar(120) NOT NULL,
	"estado" varchar(10) DEFAULT 'borrador' NOT NULL,
	"descuento" numeric(12, 2) DEFAULT '0' NOT NULL,
	"notas" text,
	"vence_en" date,
	"creado_por" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"aceptado_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "productos" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(140) NOT NULL,
	"codigo" varchar(30),
	"tipo" varchar(10) DEFAULT 'venta' NOT NULL,
	"precio" numeric(12, 2) DEFAULT '0' NOT NULL,
	"costo" numeric(12, 2) DEFAULT '0' NOT NULL,
	"exento_iva" boolean DEFAULT true NOT NULL,
	"stock_minimo" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "productos_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "ventas_productos" (
	"id" serial PRIMARY KEY NOT NULL,
	"sede_id" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"metodo" "metodo_pago" DEFAULT 'efectivo' NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"cliente" varchar(120),
	"usuario_id" integer,
	"anulada" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "encuestas" ADD CONSTRAINT "encuestas_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuestas" ADD CONSTRAINT "encuestas_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuestas" ADD CONSTRAINT "encuestas_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_venta_id_ventas_productos_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas_productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_abonos" ADD CONSTRAINT "presupuesto_abonos_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_abonos" ADD CONSTRAINT "presupuesto_abonos_pago_id_pagos_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pagos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_items" ADD CONSTRAINT "presupuesto_items_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_items" ADD CONSTRAINT "presupuesto_items_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_productos" ADD CONSTRAINT "ventas_productos_sede_id_sedes_id_fk" FOREIGN KEY ("sede_id") REFERENCES "public"."sedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_productos" ADD CONSTRAINT "ventas_productos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "encuestas_respondida_idx" ON "encuestas" USING btree ("respondida_en");--> statement-breakpoint
CREATE INDEX "mov_inv_producto_idx" ON "movimientos_inventario" USING btree ("producto_id","sede_id");--> statement-breakpoint
CREATE INDEX "mov_inv_fecha_idx" ON "movimientos_inventario" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "presupuesto_abonos_idx" ON "presupuesto_abonos" USING btree ("presupuesto_id");--> statement-breakpoint
CREATE INDEX "presupuesto_items_idx" ON "presupuesto_items" USING btree ("presupuesto_id");--> statement-breakpoint
CREATE INDEX "presupuestos_paciente_idx" ON "presupuestos" USING btree ("paciente_id","creado_en");--> statement-breakpoint
CREATE INDEX "ventas_productos_fecha_idx" ON "ventas_productos" USING btree ("sede_id","fecha");--> statement-breakpoint
-- El kardex es de sólo agregar: un error se corrige con un movimiento de ajuste, no editando.
CREATE TRIGGER movimientos_inventario_inmodificables BEFORE UPDATE OR DELETE ON "movimientos_inventario" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();

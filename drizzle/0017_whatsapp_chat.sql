CREATE TABLE "wa_conversaciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"telefono" varchar(20) NOT NULL,
	"nombre" varchar(120),
	"paciente_id" integer,
	"asesora_id" integer,
	"estado" varchar(10) DEFAULT 'abierta' NOT NULL,
	"no_leidos" integer DEFAULT 0 NOT NULL,
	"ultimo_mensaje_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_texto" varchar(160),
	CONSTRAINT "wa_conversaciones_telefono_unique" UNIQUE("telefono")
);
--> statement-breakpoint
CREATE TABLE "wa_mensajes" (
	"id" serial PRIMARY KEY NOT NULL,
	"conversacion_id" integer NOT NULL,
	"direccion" varchar(8) NOT NULL,
	"origen" varchar(10) NOT NULL,
	"usuario_id" integer,
	"texto" text NOT NULL,
	"wa_id" varchar(100),
	"estado" varchar(12) DEFAULT 'enviado' NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wa_mensajes_wa_id_unique" UNIQUE("wa_id")
);
--> statement-breakpoint
CREATE TABLE "wa_reglas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"palabras" text NOT NULL,
	"respuesta" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD CONSTRAINT "wa_conversaciones_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_conversaciones" ADD CONSTRAINT "wa_conversaciones_asesora_id_usuarios_id_fk" FOREIGN KEY ("asesora_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_mensajes" ADD CONSTRAINT "wa_mensajes_conversacion_id_wa_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."wa_conversaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_mensajes" ADD CONSTRAINT "wa_mensajes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wa_conv_estado_idx" ON "wa_conversaciones" USING btree ("estado","ultimo_mensaje_en");--> statement-breakpoint
CREATE INDEX "wa_msj_conv_idx" ON "wa_mensajes" USING btree ("conversacion_id","fecha");
--> statement-breakpoint
CREATE TRIGGER wa_mensajes_no_borrar BEFORE DELETE ON "wa_mensajes" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
-- Sólo puede cambiar el estado de entrega (enviado, entregado, leído); el texto y el autor, nunca.
CREATE FUNCTION wa_mensajes_solo_estado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.texto IS DISTINCT FROM OLD.texto OR NEW.usuario_id IS DISTINCT FROM OLD.usuario_id OR NEW.origen IS DISTINCT FROM OLD.origen
     OR NEW.direccion IS DISTINCT FROM OLD.direccion OR NEW.fecha IS DISTINCT FROM OLD.fecha OR NEW.conversacion_id IS DISTINCT FROM OLD.conversacion_id THEN
    RAISE EXCEPTION 'Los mensajes de WhatsApp no se pueden modificar';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER wa_mensajes_inmodificables BEFORE UPDATE ON "wa_mensajes" FOR EACH ROW EXECUTE FUNCTION wa_mensajes_solo_estado();
--> statement-breakpoint
INSERT INTO "wa_reglas" ("nombre", "palabras", "respuesta") VALUES
('Saludo', 'hola,buenas,buenos dias,buenas tardes,buenas noches', 'Hola, gracias por escribir al centro de la Dra. Angélica Gnecco. En un momento una asesora te atenderá. Mientras tanto, cuéntanos en qué podemos ayudarte.'),
('Horarios', 'horario,horarios,atienden,abierto', 'Nuestro horario de atención lo confirma la asesora en un momento. Gracias por tu paciencia.');

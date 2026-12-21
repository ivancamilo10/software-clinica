CREATE TABLE "fotos_paciente" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(10) NOT NULL,
	"zona" varchar(120),
	"nota" text,
	"mime" varchar(30) NOT NULL,
	"datos" text NOT NULL,
	"miniatura" text NOT NULL,
	"bytes" integer NOT NULL,
	"consentimiento_id" integer,
	"tomada_por" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" varchar(64),
	"huella" varchar(64) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fotos_paciente" ADD CONSTRAINT "fotos_paciente_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fotos_paciente" ADD CONSTRAINT "fotos_paciente_consentimiento_id_consentimientos_firmados_id_fk" FOREIGN KEY ("consentimiento_id") REFERENCES "public"."consentimientos_firmados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fotos_paciente" ADD CONSTRAINT "fotos_paciente_tomada_por_usuarios_id_fk" FOREIGN KEY ("tomada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fotos_paciente_idx" ON "fotos_paciente" USING btree ("paciente_id","fecha");
--> statement-breakpoint
CREATE TRIGGER fotos_paciente_inmodificables BEFORE UPDATE OR DELETE ON "fotos_paciente" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
-- Texto base (BORRADOR: debe revisarlo el asesor jurídico de la institución).
INSERT INTO "plantillas_consentimiento" ("tipo", "nombre", "texto") VALUES
('imagenes', 'Consentimiento para registro fotográfico (antes y después)', $t$Yo, {{paciente}}, identificado(a) con documento {{documento}}, autorizo a {{clinica}} para tomar fotografías de las zonas de mi cuerpo relacionadas con mi atención, antes, durante y después de los procedimientos.

Entiendo que: (1) las fotografías forman parte de mi historia clínica y se conservan con la misma reserva y por el mismo tiempo que ella; (2) se usan para valorar mi evolución, comparar resultados y garantizar la calidad de la atención; (3) no se publicarán ni se usarán en redes sociales, publicidad o material académico sin una autorización mía, aparte y por escrito; (4) puedo revocar esta autorización en cualquier momento para fotografías futuras, sin que ello afecte mi atención.

Fecha: {{fecha}}.$t$);

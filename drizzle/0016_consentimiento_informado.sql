CREATE TABLE "consentimientos_firmados" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"plantilla_id" integer,
	"tipo" varchar(20) NOT NULL,
	"titulo" varchar(120) NOT NULL,
	"version" integer NOT NULL,
	"texto" text NOT NULL,
	"procedimiento" varchar(200),
	"decision" varchar(10) NOT NULL,
	"firmante_nombre" varchar(120) NOT NULL,
	"firmante_documento" varchar(30) NOT NULL,
	"firmante_relacion" varchar(20) NOT NULL,
	"parentesco" varchar(60),
	"firma" text NOT NULL,
	"registrado_por" integer,
	"profesional_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" varchar(64),
	"huella" varchar(64) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plantillas_consentimiento" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"nombre" varchar(120) NOT NULL,
	"texto" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"actualizada_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD CONSTRAINT "consentimientos_firmados_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD CONSTRAINT "consentimientos_firmados_plantilla_id_plantillas_consentimiento_id_fk" FOREIGN KEY ("plantilla_id") REFERENCES "public"."plantillas_consentimiento"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD CONSTRAINT "consentimientos_firmados_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos_firmados" ADD CONSTRAINT "consentimientos_firmados_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_firmados_paciente_idx" ON "consentimientos_firmados" USING btree ("paciente_id","fecha");
--> statement-breakpoint
-- El consentimiento firmado es un documento: no se modifica (sólo se agregan nuevos).
CREATE TRIGGER consentimientos_firmados_inmodificables BEFORE UPDATE ON "consentimientos_firmados" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
-- Textos base. Son BORRADORES: la institución debe revisarlos con su asesor jurídico y ajustarlos desde Consentimientos.
INSERT INTO "plantillas_consentimiento" ("tipo", "nombre", "texto") VALUES
('datos', 'Autorización para el tratamiento de datos personales', $t$Yo, {{paciente}}, identificado(a) con documento {{documento}}, autorizo de manera libre, previa, expresa e informada a {{clinica}} para recolectar, almacenar, usar y conservar mis datos personales y mis datos sensibles de salud, conforme a la Ley 1581 de 2012 y sus normas reglamentarias.

Finalidades: prestar los servicios de salud solicitados, construir y conservar mi historia clínica, programar y recordar citas, facturar los servicios y reportar a las entidades que la ley exige.

Declaro que se me informó que: (1) los datos de salud son sensibles y no estoy obligado(a) a autorizar su tratamiento, aunque sin ellos no es posible prestar el servicio; (2) tengo derecho a conocer, actualizar, rectificar y suprimir mis datos y a revocar esta autorización, salvo cuando exista un deber legal de conservarlos, como el de la historia clínica; (3) puedo ejercer estos derechos por los canales de atención de la institución.

Para constancia firmo en la fecha {{fecha}}.$t$),
('atencion', 'Consentimiento informado para la atención en salud', $t$Yo, {{paciente}}, identificado(a) con documento {{documento}}, declaro que el profesional de la salud de {{clinica}} me explicó, en un lenguaje claro y comprensible, mi condición de salud, la atención que se me propone, sus beneficios esperados, sus riesgos y las alternativas disponibles, incluida la posibilidad de no recibir la atención y sus consecuencias.

Tuve la oportunidad de hacer preguntas y fueron resueltas a mi satisfacción. Entiendo que puedo retirar mi consentimiento en cualquier momento, sin que ello afecte la calidad de la atención que reciba.

Autorizo la atención en salud que se me preste y el registro de la información clínica en mi historia clínica, que es reservada y sólo puede ser conocida por las personas y en los casos que la ley permite.

Para constancia firmo en la fecha {{fecha}}.$t$),
('procedimiento', 'Consentimiento informado para procedimiento', $t$Yo, {{paciente}}, identificado(a) con documento {{documento}}, declaro que el profesional de {{clinica}} me explicó el procedimiento «{{procedimiento}}»: en qué consiste, para qué se realiza, cómo se hace, los beneficios esperados, los riesgos y complicaciones posibles, las molestias previsibles, las alternativas de manejo y lo que puede ocurrir si decido no realizarlo.

Informé al profesional sobre mis antecedentes, alergias y medicamentos que uso. Tuve la oportunidad de hacer preguntas y fueron resueltas. Entiendo que ningún procedimiento está libre de riesgos ni se puede garantizar un resultado, y que puedo retirar mi decisión antes de que se realice.

Mi decisión, registrada con esta firma, es libre y voluntaria.

Fecha: {{fecha}}.$t$);

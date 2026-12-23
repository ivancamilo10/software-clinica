CREATE TABLE "casos_vitrina" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"antes_id" integer NOT NULL,
	"despues_id" integer NOT NULL,
	"titulo" varchar(80) NOT NULL,
	"creado_por" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"retirado_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "contactos_recuperacion" (
	"id" serial PRIMARY KEY NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(12) NOT NULL,
	"usuario_id" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "casos_vitrina" ADD CONSTRAINT "casos_vitrina_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casos_vitrina" ADD CONSTRAINT "casos_vitrina_antes_id_fotos_paciente_id_fk" FOREIGN KEY ("antes_id") REFERENCES "public"."fotos_paciente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casos_vitrina" ADD CONSTRAINT "casos_vitrina_despues_id_fotos_paciente_id_fk" FOREIGN KEY ("despues_id") REFERENCES "public"."fotos_paciente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casos_vitrina" ADD CONSTRAINT "casos_vitrina_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactos_recuperacion" ADD CONSTRAINT "contactos_recuperacion_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactos_recuperacion" ADD CONSTRAINT "contactos_recuperacion_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "casos_vitrina_par" ON "casos_vitrina" USING btree ("antes_id","despues_id");--> statement-breakpoint
CREATE INDEX "contactos_recuperacion_idx" ON "contactos_recuperacion" USING btree ("paciente_id","fecha");
--> statement-breakpoint
ALTER TABLE "casos_vitrina" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "contactos_recuperacion" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Texto base (BORRADOR: debe revisarlo el asesor jurídico de la institución).
INSERT INTO "plantillas_consentimiento" ("tipo", "nombre", "texto") VALUES
('difusion', 'Autorización para mostrar y publicar mis resultados', $t$Yo, {{paciente}}, identificado(a) con documento {{documento}}, autorizo a {{clinica}} para usar mis fotografías de antes y después con el fin de mostrar los resultados de sus tratamientos.

Entiendo que: (1) pueden mostrarse a otros pacientes en la consulta y publicarse en las redes sociales, la página web y el material informativo de {{clinica}}; (2) no se incluirá mi nombre, mi documento ni otro dato de mi historia clínica, aunque es posible que alguien me reconozca por mi rostro u otros rasgos; (3) esta autorización es voluntaria, gratuita y distinta de la que firmé para el registro fotográfico: si no la doy, mi atención no cambia; (4) puedo revocarla en cualquier momento. Desde ese día {{clinica}} deja de mostrarlas y retira lo que haya publicado en sus propios medios, pero no puede recuperar las copias que otras personas hayan guardado; (5) las fotografías son datos sensibles y puedo consultar, corregir o pedir que se supriman de esos usos.

Si el paciente es menor de edad, firma su representante legal, teniendo en cuenta la opinión del menor.

Fecha: {{fecha}}.$t$);

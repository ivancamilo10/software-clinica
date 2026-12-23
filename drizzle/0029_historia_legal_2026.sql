CREATE TABLE "consentimiento_zonas" (
	"consentimiento_id" integer PRIMARY KEY NOT NULL,
	"zonas" text[] NOT NULL,
	"elegidas_por" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "acompanante" varchar(160);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "regimen" varchar(30);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "zona" varchar(10);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "identidad_genero" varchar(30);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "etnia" varchar(30);--> statement-breakpoint
ALTER TABLE "pacientes" ADD COLUMN "discapacidad" varchar(30);--> statement-breakpoint
ALTER TABLE "consentimiento_zonas" ADD CONSTRAINT "consentimiento_zonas_consentimiento_id_consentimientos_firmados_id_fk" FOREIGN KEY ("consentimiento_id") REFERENCES "public"."consentimientos_firmados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimiento_zonas" ADD CONSTRAINT "consentimiento_zonas_elegidas_por_usuarios_id_fk" FOREIGN KEY ("elegidas_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "consentimiento_zonas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- La huella cubre también al acompañante. concat_ws omite los NULL: lo firmado antes conserva su huella.
CREATE OR REPLACE FUNCTION huella_consulta(c consultas) RETURNS varchar LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT encode(sha256(convert_to(concat_ws('|',
    c.id, c.paciente_id, c.profesional_id,
    to_char(c.fecha AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    coalesce(c.motivo, ''), coalesce(c.anamnesis, ''), coalesce(c.examen_fisico, ''),
    coalesce(c.diagnostico, ''), coalesce(c.codigo_cie10, ''), coalesce(c.tratamiento, ''), coalesce(c.receta, ''),
    coalesce(c.presion_sistolica::text, ''), coalesce(c.presion_diastolica::text, ''), coalesce(c.frecuencia_cardiaca::text, ''),
    coalesce(c.temperatura::text, ''), coalesce(c.saturacion::text, ''), coalesce(c.peso::text, ''), coalesce(c.talla::text, ''),
    to_char(c.firmada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    'fr=' || c.frecuencia_respiratoria::text, 'ant=' || c.antecedentes, 'rs=' || c.revision_sistemas, 'an=' || c.analisis,
    'dr=' || c.diagnosticos_relacionados, 'td=' || c.tipo_diagnostico, 'fin=' || c.finalidad, 'ce=' || c.causa_externa,
    'ord=' || c.ordenes, 'inc=' || c.incapacidad_dias::text, 'rem=' || c.remision, 'rec=' || c.recomendaciones, 'ctl=' || c.control,
    'ea=' || c.enfermedad_actual, 'evo=' || c.evolucion, 'ia=' || c.ia_asistida::text, 'autor=' || c.autor_nombre,
    'reg=' || c.autor_registro, 'firma=' || encode(sha256(convert_to(c.autor_firma, 'UTF8')), 'hex'), 'uid=' || c.autor_usuario_id::text, 'aco=' || c.acompanante
  ), 'UTF8')), 'hex')
$$;
--> statement-breakpoint
-- Anexo de la historia (Res. 1995 de 1999, art. 11). Texto base: lo revisa el asesor jurídico de la consulta.
INSERT INTO "plantillas_consentimiento" ("tipo", "nombre", "texto") VALUES
('retiro', 'Declaración de retiro voluntario', 'Yo, {{paciente}}, identificado(a) con {{documento}}, declaro que decido por mi propia voluntad retirarme de la atención o suspender el tratamiento «{{procedimiento}}» en {{clinica}}, antes de que el profesional tratante me dé salida o lo dé por terminado.

El profesional me explicó en palabras claras mi estado actual, los riesgos de no continuar, los signos de alarma por los que debo consultar de inmediato y las alternativas que tengo. Pude hacer preguntas y fueron resueltas.

Entiendo que puedo volver a consultar cuando lo necesite y que esta decisión no me quita el derecho a ser atendido(a) ni a recibir copia de mi historia clínica.

Fecha: {{fecha}}.');
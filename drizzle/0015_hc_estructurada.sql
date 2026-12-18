ALTER TABLE "consultas" ADD COLUMN "frecuencia_respiratoria" integer;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "antecedentes" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "revision_sistemas" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "analisis" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "diagnosticos_relacionados" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "tipo_diagnostico" varchar(20);--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "finalidad" varchar(30);--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "causa_externa" varchar(30);--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "ordenes" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "incapacidad_dias" integer;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "remision" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "recomendaciones" text;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "control" varchar(100);
--> statement-breakpoint
-- La huella ahora cubre también los campos nuevos. Cada uno lleva su etiqueta y, si es NULL, concat_ws lo omite:
-- las consultas anteriores (todos NULL) conservan exactamente la misma huella y siguen verificando como íntegras.
CREATE OR REPLACE FUNCTION huella_consulta(c consultas) RETURNS varchar LANGUAGE sql STABLE AS $$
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
    'ord=' || c.ordenes, 'inc=' || c.incapacidad_dias::text, 'rem=' || c.remision, 'rec=' || c.recomendaciones, 'ctl=' || c.control
  ), 'UTF8')), 'hex')
$$;

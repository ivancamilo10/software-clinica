CREATE TYPE "public"."accion_auditoria" AS ENUM('inicio_sesion', 'inicio_fallido', 'ver_hc', 'crear_consulta', 'enmienda', 'acceso_emergencia', 'acceso_denegado');--> statement-breakpoint
CREATE TABLE "accesos_emergencia" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"paciente_id" integer NOT NULL,
	"tipo" varchar(40) NOT NULL,
	"motivo" text NOT NULL,
	"desde" timestamp with time zone DEFAULT now() NOT NULL,
	"hasta" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auditoria" (
	"id" serial PRIMARY KEY NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"usuario_id" integer,
	"usuario" varchar(120) NOT NULL,
	"rol" varchar(20),
	"accion" "accion_auditoria" NOT NULL,
	"paciente_id" integer,
	"consulta_id" integer,
	"detalle" text,
	"ip" varchar(64)
);
--> statement-breakpoint
CREATE TABLE "enmiendas" (
	"id" serial PRIMARY KEY NOT NULL,
	"consulta_id" integer NOT NULL,
	"profesional_id" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"motivo" varchar(200) NOT NULL,
	"texto" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "firmada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consultas" ADD COLUMN "huella" varchar(64);--> statement-breakpoint
ALTER TABLE "accesos_emergencia" ADD CONSTRAINT "accesos_emergencia_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accesos_emergencia" ADD CONSTRAINT "accesos_emergencia_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enmiendas" ADD CONSTRAINT "enmiendas_consulta_id_consultas_id_fk" FOREIGN KEY ("consulta_id") REFERENCES "public"."consultas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enmiendas" ADD CONSTRAINT "enmiendas_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accesos_usuario_paciente_idx" ON "accesos_emergencia" USING btree ("usuario_id","paciente_id","hasta");--> statement-breakpoint
CREATE INDEX "auditoria_fecha_idx" ON "auditoria" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "auditoria_paciente_idx" ON "auditoria" USING btree ("paciente_id","fecha");--> statement-breakpoint
CREATE INDEX "enmiendas_consulta_idx" ON "enmiendas" USING btree ("consulta_id");
--> statement-breakpoint
-- Huella (SHA-256) del contenido clínico de una consulta. No incluye turno_id: si se borra el turno, la consulta sigue íntegra.
CREATE OR REPLACE FUNCTION huella_consulta(c consultas) RETURNS varchar LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|',
    c.id, c.paciente_id, c.profesional_id,
    to_char(c.fecha AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    coalesce(c.motivo, ''), coalesce(c.anamnesis, ''), coalesce(c.examen_fisico, ''),
    coalesce(c.diagnostico, ''), coalesce(c.codigo_cie10, ''), coalesce(c.tratamiento, ''), coalesce(c.receta, ''),
    coalesce(c.presion_sistolica::text, ''), coalesce(c.presion_diastolica::text, ''), coalesce(c.frecuencia_cardiaca::text, ''),
    coalesce(c.temperatura::text, ''), coalesce(c.saturacion::text, ''), coalesce(c.peso::text, ''), coalesce(c.talla::text, ''),
    to_char(c.firmada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')
  ), 'UTF8')), 'hex')
$$;--> statement-breakpoint
-- Backfill: las consultas existentes quedan firmadas en su propia fecha.
UPDATE "consultas" SET "firmada_en" = "fecha" WHERE "firmada_en" IS NULL;--> statement-breakpoint
UPDATE "consultas" c SET "huella" = huella_consulta(c) WHERE "huella" IS NULL;--> statement-breakpoint
-- Al insertar: firma y huella las pone la base, no el formulario.
CREATE OR REPLACE FUNCTION firmar_consulta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.firmada_en := coalesce(NEW.firmada_en, now());
  NEW.huella := huella_consulta(NEW);
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER consultas_firmar BEFORE INSERT ON "consultas" FOR EACH ROW EXECUTE FUNCTION firmar_consulta();--> statement-breakpoint
-- Una consulta firmada no se modifica (sólo puede cambiar turno_id, que no es contenido clínico).
CREATE OR REPLACE FUNCTION consulta_inmodificable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.huella IS DISTINCT FROM OLD.huella OR huella_consulta(NEW) IS DISTINCT FROM OLD.huella THEN
    RAISE EXCEPTION 'La consulta % está firmada: no se modifica, se agrega una enmienda.', OLD.id;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER consultas_inmodificables BEFORE UPDATE ON "consultas" FOR EACH ROW EXECUTE FUNCTION consulta_inmodificable();--> statement-breakpoint
CREATE OR REPLACE FUNCTION rechazar_cambios() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La tabla % es de sólo agregar: no admite %.', TG_TABLE_NAME, TG_OP;
END $$;--> statement-breakpoint
CREATE TRIGGER auditoria_inamovible BEFORE UPDATE OR DELETE ON "auditoria" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();--> statement-breakpoint
CREATE TRIGGER enmiendas_inmodificables BEFORE UPDATE ON "enmiendas" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();
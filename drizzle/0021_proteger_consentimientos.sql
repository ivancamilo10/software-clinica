CREATE TABLE "consentimiento_revocatorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"consentimiento_id" integer NOT NULL,
	"solicitante" varchar(120) NOT NULL,
	"motivo" text,
	"registrado_por" integer,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consentimiento_revocatorias_consentimiento_id_unique" UNIQUE("consentimiento_id")
);
--> statement-breakpoint
ALTER TABLE "consentimiento_revocatorias" ADD CONSTRAINT "consentimiento_revocatorias_consentimiento_id_consentimientos_firmados_id_fk" FOREIGN KEY ("consentimiento_id") REFERENCES "public"."consentimientos_firmados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimiento_revocatorias" ADD CONSTRAINT "consentimiento_revocatorias_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER consentimientos_firmados_no_borrar BEFORE DELETE ON "consentimientos_firmados" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();--> statement-breakpoint
CREATE TRIGGER consentimiento_revocatorias_inmodificables BEFORE UPDATE OR DELETE ON "consentimiento_revocatorias" FOR EACH ROW EXECUTE FUNCTION rechazar_cambios();

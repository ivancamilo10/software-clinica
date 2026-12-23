ALTER TABLE "pacientes" ADD COLUMN "es_prueba" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- El paciente que la clínica creó sólo para probar las fotos.
UPDATE "pacientes" SET es_prueba = true WHERE documento = '000000' AND nombres || ' ' || apellidos = 'Paciente de Prueba';
--> statement-breakpoint
-- La marca se decide al crear al paciente. Una historia real nunca puede pasar a ser «de prueba» para borrarla.
CREATE TRIGGER pacientes_prueba_fija BEFORE UPDATE ON "pacientes" FOR EACH ROW WHEN (NEW.es_prueba IS DISTINCT FROM OLD.es_prueba) EXECUTE FUNCTION rechazar_cambios();
--> statement-breakpoint
-- Igual que rechazar_cambios(), salvo que deja BORRAR (no modificar) lo que es de un paciente de prueba.
CREATE FUNCTION rechazar_salvo_prueba() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE pid integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME = 'enmiendas' THEN SELECT paciente_id INTO pid FROM consultas WHERE id = OLD.consulta_id;
    ELSIF TG_TABLE_NAME = 'consentimiento_revocatorias' THEN SELECT paciente_id INTO pid FROM consentimientos_firmados WHERE id = OLD.consentimiento_id;
    ELSIF TG_TABLE_NAME = 'aplicacion_anulaciones' THEN SELECT paciente_id INTO pid FROM aplicaciones_faciales WHERE id = OLD.aplicacion_id;
    ELSIF TG_TABLE_NAME = 'lesion_seguimientos' THEN SELECT paciente_id INTO pid FROM lesiones WHERE id = OLD.lesion_id;
    ELSE pid := OLD.paciente_id;
    END IF;
    IF EXISTS (SELECT 1 FROM pacientes WHERE id = pid AND es_prueba) THEN RETURN OLD; END IF;
  END IF;
  RAISE EXCEPTION 'La tabla % es de sólo agregar: no admite %.', TG_TABLE_NAME, TG_OP;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION consulta_inmodificable() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.paciente_id = OLD.paciente_id AND EXISTS (SELECT 1 FROM pacientes WHERE id = OLD.paciente_id AND es_prueba) THEN
    NEW.huella := huella_consulta(NEW);
    RETURN NEW;
  END IF;
  IF NEW.huella IS DISTINCT FROM OLD.huella OR huella_consulta(NEW) IS DISTINCT FROM OLD.huella THEN
    RAISE EXCEPTION 'La consulta % está firmada: no se modifica, se agrega una enmienda.', OLD.id;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER consultas_no_borrar ON "consultas";
--> statement-breakpoint
CREATE TRIGGER consultas_no_borrar BEFORE DELETE ON "consultas" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER consentimientos_firmados_no_borrar ON "consentimientos_firmados";
--> statement-breakpoint
CREATE TRIGGER consentimientos_firmados_no_borrar BEFORE DELETE ON "consentimientos_firmados" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER fotos_paciente_inmodificables ON "fotos_paciente";
--> statement-breakpoint
CREATE TRIGGER fotos_paciente_inmodificables BEFORE UPDATE OR DELETE ON "fotos_paciente" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER documentos_inalterables ON "documentos";
--> statement-breakpoint
CREATE TRIGGER documentos_inalterables BEFORE UPDATE OR DELETE ON "documentos" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER enmiendas_inmodificables ON "enmiendas";
--> statement-breakpoint
CREATE TRIGGER enmiendas_inmodificables BEFORE UPDATE OR DELETE ON "enmiendas" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER lesion_seguimientos_inmodificables ON "lesion_seguimientos";
--> statement-breakpoint
CREATE TRIGGER lesion_seguimientos_inmodificables BEFORE UPDATE OR DELETE ON "lesion_seguimientos" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER consentimiento_revocatorias_inmodificables ON "consentimiento_revocatorias";
--> statement-breakpoint
CREATE TRIGGER consentimiento_revocatorias_inmodificables BEFORE UPDATE OR DELETE ON "consentimiento_revocatorias" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER aplicaciones_faciales_inmodificables ON "aplicaciones_faciales";
--> statement-breakpoint
CREATE TRIGGER aplicaciones_faciales_inmodificables BEFORE UPDATE OR DELETE ON "aplicaciones_faciales" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER aplicacion_anulaciones_inmodificables ON "aplicacion_anulaciones";
--> statement-breakpoint
CREATE TRIGGER aplicacion_anulaciones_inmodificables BEFORE UPDATE OR DELETE ON "aplicacion_anulaciones" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
DROP TRIGGER movimientos_saldo_inmodificables ON "movimientos_saldo";
--> statement-breakpoint
CREATE TRIGGER movimientos_saldo_inmodificables BEFORE UPDATE OR DELETE ON "movimientos_saldo" FOR EACH ROW EXECUTE FUNCTION rechazar_salvo_prueba();
--> statement-breakpoint
-- PDF de práctica con el formato anterior (huella e IP impresas): se vuelve a generar al abrir el consentimiento.
DELETE FROM "documentos" WHERE tipo = 'consentimiento' AND paciente_id IN (SELECT id FROM "pacientes" WHERE es_prueba)
  AND NOT EXISTS (SELECT 1 FROM "wa_mensajes" m WHERE m.documento_id = "documentos".id);

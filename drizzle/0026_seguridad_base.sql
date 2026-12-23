-- Toda tabla con RLS y sin políticas: la API pública de Supabase no entrega datos, tampoco en una base nueva.
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Ruta de búsqueda fija: nadie puede suplantar una tabla o función dentro de los disparadores.
ALTER FUNCTION public.actualizar_retencion() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.borrador_ia_inmodificable() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.consulta_inmodificable() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.factura_aceptada_inmodificable() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.firmar_consulta() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.firmar_enmienda() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.huella_consulta(consultas) SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.huella_enmienda(enmiendas) SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.impedir_cruce_turnos() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.rechazar_cambios() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION public.wa_mensajes_solo_estado() SET search_path = public, pg_temp;

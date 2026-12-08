ALTER TABLE "medidas_cuenta" ADD COLUMN "conservar_motivo" text;--> statement-breakpoint
ALTER TABLE "medidas_cuenta" ADD COLUMN "conservar_nota" text;--> statement-breakpoint
ALTER TABLE "medidas_cuenta" ADD COLUMN "conservar_por" text;--> statement-breakpoint
ALTER TABLE "medidas_cuenta" ADD COLUMN "conservar_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "medidas_cuenta" ADD CONSTRAINT "medidas_conservar_valido" CHECK ("medidas_cuenta"."conservar_motivo" is null
        or ("medidas_cuenta"."conservar_motivo" in ('possible_crime', 'legal_request', 'court_order', 'ongoing_investigation', 'other')
          and ("medidas_cuenta"."conservar_motivo" <> 'other' or char_length(coalesce("medidas_cuenta"."conservar_nota", '')) between 5 and 500)));--> statement-breakpoint
-- El historial sigue siendo de SOLO AÑADIR (0015). Se abren dos excepciones, cada una con su interruptor local:
--   · `jah.retencion = 'on'`: borrar filas (la tarea de los 12 meses; ya existía).
--   · `jah.conservar = 'on'`: cambiar ÚNICAMENTE las cuatro columnas `conservar_*` (marcar o soltar evidencia);
--     si cambia cualquier otra columna, se rechaza igual que antes.
CREATE OR REPLACE FUNCTION medidas_cuenta_solo_anadir() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('jah.retencion', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND current_setting('jah.conservar', true) = 'on'
     AND (to_jsonb(NEW) - 'conservar_motivo' - 'conservar_nota' - 'conservar_por' - 'conservar_en')
       = (to_jsonb(OLD) - 'conservar_motivo' - 'conservar_nota' - 'conservar_por' - 'conservar_en') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'El historial de medidas es de solo añadir: no se permite %', TG_OP;
END;
$$ LANGUAGE plpgsql;

-- La auditoría es de SOLO AÑADIR (doc 04 §C): ni UPDATE ni DELETE ni TRUNCATE, ni siquiera desde un
-- error de código. Única excepción: la tarea de retención (12 meses, doc 14) activa
-- `SET LOCAL jah.retencion = 'on'` dentro de su transacción para poder BORRAR filas antiguas.
CREATE OR REPLACE FUNCTION auditoria_solo_anadir() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('jah.retencion', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'La auditoría es de solo añadir: no se permite %', TG_OP;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER auditoria_sin_cambios
  BEFORE UPDATE OR DELETE ON auditoria
  FOR EACH ROW EXECUTE FUNCTION auditoria_solo_anadir();
--> statement-breakpoint
CREATE TRIGGER auditoria_sin_vaciar
  BEFORE TRUNCATE ON auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION auditoria_solo_anadir();

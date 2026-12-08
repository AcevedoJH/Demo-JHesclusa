-- Una cuenta SUSPENDIDA o BLOQUEADA es intocable para su dueño (BE-16): no se puede borrar ni cambiar sus datos de
-- identidad ni su contraseña. Motivo: puede ser evidencia de un delito que haya que entregar a las autoridades.
-- Esta es la SEGUNDA barrera (la primera es la API, que da 403 a todo): vale aunque un error de código, una ruta
-- nueva o la propia librería de acceso intentaran borrar o modificar.
-- Única excepción: las medidas del titular (suspender, reactivar, bloquear, borrar), que activan
-- `SET LOCAL jah.moderacion = 'on'` dentro de su transacción.
CREATE OR REPLACE FUNCTION cuenta_no_activa_intocable() RETURNS trigger AS $$
DECLARE
  estado_actual text;
BEGIN
  IF current_setting('jah.moderacion', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_TABLE_NAME = 'user' THEN
    estado_actual := OLD.estado;
    IF TG_OP = 'UPDATE' AND estado_actual <> 'active' THEN
      -- Solo pueden cambiar las columnas de moderación y la marca de actualización; cualquier otra se rechaza.
      IF (to_jsonb(NEW) - 'estado' - 'suspendido_en' - 'avisos_n' - 'ultimo_aviso_en' - 'updated_at')
         IS DISTINCT FROM
         (to_jsonb(OLD) - 'estado' - 'suspendido_en' - 'avisos_n' - 'ultimo_aviso_en' - 'updated_at') THEN
        RAISE EXCEPTION 'cuenta no activa: sus datos no se pueden modificar' USING ERRCODE = 'P0001';
      END IF;
    END IF;
  ELSE
    SELECT estado INTO estado_actual FROM "user" WHERE id = OLD.user_id;
  END IF;
  IF TG_OP = 'DELETE' AND estado_actual IS NOT NULL AND estado_actual <> 'active' THEN
    RAISE EXCEPTION 'cuenta no activa: no se puede borrar' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'account' AND estado_actual IS NOT NULL AND estado_actual <> 'active' THEN
    RAISE EXCEPTION 'cuenta no activa: sus credenciales no se pueden modificar' USING ERRCODE = 'P0001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER user_no_activa_intocable
  BEFORE UPDATE OR DELETE ON "user"
  FOR EACH ROW EXECUTE FUNCTION cuenta_no_activa_intocable();
--> statement-breakpoint
CREATE TRIGGER account_no_activa_intocable
  BEFORE UPDATE OR DELETE ON "account"
  FOR EACH ROW EXECUTE FUNCTION cuenta_no_activa_intocable();

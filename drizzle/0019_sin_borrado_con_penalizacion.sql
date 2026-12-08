-- Quien tenga o haya tenido ALGUNA penalización (suspensión, bloqueo o aviso, por leve que sea) no puede borrar su
-- cuenta por sí mismo: haría desaparecer la evidencia ante una denuncia o un requerimiento de las autoridades. Solo el
-- titular puede borrarla (las medidas activan `SET LOCAL jah.moderacion = 'on'`), bajo su responsabilidad.
-- Es una barrera TÉCNICA, no una negativa: el camino de la persona es una solicitud por el formulario que el titular
-- tramita en un mes, con motivo (doc 11 §12.4). El historial se purga a los 12 meses (retención): después la
-- cuenta vuelve a poder borrarse con normalidad.
-- Amplía la función de la 0018: además del estado actual, mira el HISTORIAL (`medidas_cuenta`) y los avisos vigentes.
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
    IF TG_OP = 'DELETE' AND (
      OLD.avisos_n > 0
      OR EXISTS (SELECT 1 FROM medidas_cuenta WHERE cuenta = OLD.id AND tipo IN ('suspend', 'block'))
    ) THEN
      RAISE EXCEPTION 'cuenta con historial de penalización: solo el titular puede borrarla' USING ERRCODE = 'P0001';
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

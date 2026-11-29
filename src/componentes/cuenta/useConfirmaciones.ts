"use client";

/**
 * Preferencias de «segunda confirmación» de la persona (se guardan en el servidor, en sus ajustes):
 *  - `pedir(clave)`: ¿hay que mostrar la ventana de confirmación? Mientras no se sabe (o si falla la
 *    carga) se contesta que SÍ: el lado seguro es preguntar.
 *  - `noVolverAPreguntar(clave)`: la persona marcó «No volver a mostrar esta ventana»; se guarda y
 *    vale en futuras sesiones hasta que la reactive en «Ajustes → Confirmaciones».
 */
import { useCallback, useEffect, useState } from "react";
import { useDatos } from "@/datos/fuente";
import type { ClaveConfirmacion, Confirmaciones } from "@/datos/tipos";

export function useConfirmaciones() {
  const datos = useDatos();
  const [conf, setConf] = useState<Confirmaciones | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setConf(a.confirmaciones))
      .catch(() => undefined); // sin saberlo, se sigue preguntando
    return () => {
      activo = false;
    };
  }, [datos]);

  const pedir = useCallback((clave: ClaveConfirmacion) => conf?.[clave] ?? true, [conf]);

  const noVolverAPreguntar = useCallback(
    async (clave: ClaveConfirmacion) => {
      setConf((c) => (c ? { ...c, [clave]: false } : c));
      try {
        const guardado = await datos.ajustes.guardar({ confirmaciones: { [clave]: false } });
        setConf(guardado.confirmaciones);
      } catch {
        // Si no se pudo guardar, se vuelve a preguntar la próxima vez.
        setConf((c) => (c ? { ...c, [clave]: true } : c));
      }
    },
    [datos],
  );

  return { pedir, noVolverAPreguntar };
}

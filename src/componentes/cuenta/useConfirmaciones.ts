"use client";

/**
 * The person's "second confirmation" preferences (stored on the server, in their settings):
 *  - `pedir(clave)`: must the confirmation window be shown? While unknown (or if loading
 *    fails) the answer is YES: the safe side is to ask.
 *  - `noVolverAPreguntar(clave)`: the person ticked "Do not show this window again"; it is stored and
 *    holds in future sessions until they re-enable it in "Settings → Confirmations".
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
      .catch(() => undefined); // without knowing, it keeps asking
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
        // If it could not be saved, it asks again next time.
        setConf((c) => (c ? { ...c, [clave]: true } : c));
      }
    },
    [datos],
  );

  return { pedir, noVolverAPreguntar };
}

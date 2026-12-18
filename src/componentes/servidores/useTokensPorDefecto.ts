"use client";

/**
 * Default values of NEW tokens (Preferences → Default token expiry). Returns
 * `null` until they arrive from the account. Registration forms use them ONLY to fill in their fields while the
 * person has not touched anything; each token can be created with another expiry.
 */
import { useEffect, useState } from "react";
import { useDatos } from "@/datos/fuente";
import type { PreferenciasTokens } from "@/datos/tipos";

export function useTokensPorDefecto(): PreferenciasTokens | null {
  const datos = useDatos();
  const [def, setDef] = useState<PreferenciasTokens | null>(null);
  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setDef(a.tokens))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);
  return def;
}

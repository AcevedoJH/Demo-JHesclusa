"use client";

/**
 * Valores por defecto de los tokens NUEVOS (Preferencias → Caducidad por defecto de tokens, punto 9). Devuelve
 * `null` hasta que llegan de la cuenta. Los formularios de alta los usan SOLO para rellenar sus campos mientras la
 * persona no haya tocado nada; cada token se puede crear con otra caducidad.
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

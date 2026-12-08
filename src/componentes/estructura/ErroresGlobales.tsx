"use client";

/**
 * Reacciona a los errores que afectan a toda la aplicación (ver datos/eventosGlobales.ts):
 *  - Sesión caducada (401): se olvida la sesión local; el diseño del panel lleva solo a /login.
 *  - Baja programada (`deletion_pending`): se lleva a /reactivate para elegir entre reactivar o seguir con la baja.
 *  - Cuenta suspendida: se lleva a la pantalla de cuenta suspendida (salvo que ya esté en ella).
 */
import { useEffect } from "react";
import {
  EVENTO_BAJA_PENDIENTE,
  EVENTO_CUENTA_SUSPENDIDA,
  EVENTO_SESION_CADUCADA,
} from "@/datos/eventosGlobales";
import { useSesion } from "@/datos/sesion";

export function ErroresGlobales() {
  const { caducar } = useSesion();

  useEffect(() => {
    const alCaducar = () => caducar();
    const alSuspender = () => {
      // Navegación completa a propósito: así se descarta todo el estado local de la sesión anterior.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a propósito (ver arriba)
      if (window.location.pathname !== "/suspended") window.location.href = "/suspended";
    };
    const alBajaPendiente = () => {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a propósito (ver arriba)
      if (window.location.pathname !== "/reactivate") window.location.href = "/reactivate";
    };
    window.addEventListener(EVENTO_BAJA_PENDIENTE, alBajaPendiente);
    window.addEventListener(EVENTO_SESION_CADUCADA, alCaducar);
    window.addEventListener(EVENTO_CUENTA_SUSPENDIDA, alSuspender);
    return () => {
      window.removeEventListener(EVENTO_BAJA_PENDIENTE, alBajaPendiente);
      window.removeEventListener(EVENTO_SESION_CADUCADA, alCaducar);
      window.removeEventListener(EVENTO_CUENTA_SUSPENDIDA, alSuspender);
    };
  }, [caducar]);

  return null;
}

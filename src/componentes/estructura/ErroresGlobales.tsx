"use client";

/**
 * Reacts to errors that affect the whole application (see datos/eventosGlobales.ts):
 *  - Expired session (401): the local session is forgotten; the panel layout leads to /login by itself.
 *  - Scheduled deletion (`deletion_pending`): it leads to /reactivate to choose between reactivating or continuing with the deletion.
 *  - Suspended account: it leads to the suspended-account screen (unless already on it).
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
      // Full navigation on purpose: so all the previous session's local state is discarded.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- on purpose (see above)
      if (window.location.pathname !== "/suspended") window.location.href = "/suspended";
    };
    const alBajaPendiente = () => {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- on purpose (see above)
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

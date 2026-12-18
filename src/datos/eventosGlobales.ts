/**
 * Errors that affect the WHOLE application, not one screen: the session expires (401) or the account is
 * suspended. The HTTP client announces them with a browser event and `ErroresGlobales` (in the React
 * tree) reacts: it closes the local session or goes to the suspended-account screen.
 */
import type { ErrorFuente } from "./errores";

export const EVENTO_SESION_CADUCADA = "jah:sesion-caducada";
export const EVENTO_CUENTA_SUSPENDIDA = "jah:cuenta-suspendida";
/** The account has a scheduled deletion: the session is limited until the person presses "Reactivate". */
export const EVENTO_BAJA_PENDIENTE = "jah:baja-pendiente";

/** Called by the HTTP client on every error; only global ones generate an event. */
export function avisarErrorGlobal(err: ErrorFuente): void {
  if (typeof window === "undefined") return;
  if (err.codigo === "no_autenticado") window.dispatchEvent(new Event(EVENTO_SESION_CADUCADA));
  else if (err.codigo === "cuenta_suspendida")
    window.dispatchEvent(new Event(EVENTO_CUENTA_SUSPENDIDA));
  else if (err.codigo === "baja_pendiente") window.dispatchEvent(new Event(EVENTO_BAJA_PENDIENTE));
}

/**
 * Errores que afectan a TODA la aplicación, no a una pantalla: la sesión caduca (401) o la cuenta queda
 * suspendida. El cliente HTTP los anuncia con un evento del navegador y `ErroresGlobales` (en el árbol
 * de React) reacciona: cierra la sesión local o lleva a la pantalla de cuenta suspendida.
 */
import type { ErrorFuente } from "./errores";

export const EVENTO_SESION_CADUCADA = "jah:sesion-caducada";
export const EVENTO_CUENTA_SUSPENDIDA = "jah:cuenta-suspendida";
/** La cuenta tiene la baja programada: la sesión está limitada hasta que la persona pulse «Reactivar». */
export const EVENTO_BAJA_PENDIENTE = "jah:baja-pendiente";

/** Lo llama el cliente HTTP ante cada error; solo los globales generan evento. */
export function avisarErrorGlobal(err: ErrorFuente): void {
  if (typeof window === "undefined") return;
  if (err.codigo === "no_autenticado") window.dispatchEvent(new Event(EVENTO_SESION_CADUCADA));
  else if (err.codigo === "cuenta_suspendida")
    window.dispatchEvent(new Event(EVENTO_CUENTA_SUSPENDIDA));
  else if (err.codigo === "baja_pendiente") window.dispatchEvent(new Event(EVENTO_BAJA_PENDIENTE));
}

/**
 * Errores que puede devolver «el servidor» a la interfaz, con un código estable.
 * La interfaz decide el mensaje según el código (no según un texto del servidor).
 * Equivalencias con la API de administración (doc 05 y doc 26 §6):
 *   version → 412 · estado → 409 · validacion → 422 · fecha_proxima → 422 publish_at_too_soon
 *   no_existe → 404 · confianza → 422 trust_required · url_no_permitida → 422 ssrf_blocked / host_blocked
 *   sin_2fa → 422 (la persona no tiene 2FA) · prohibido → 403 (no se puede tocar al titular)
 *   clave → 403 (la contraseña que confirma una acción delicada no es correcta)
 *   limite → 409 (tope de invitaciones pendientes o de reenvíos)
 *   inesperado → 500 u otro
 */
import type { Problema } from "@/lib/reglasPublicacion";

export type CodigoErrorFuente =
  | "version"
  | "estado"
  | "validacion"
  | "fecha_proxima"
  | "no_existe"
  | "confianza"
  | "url_no_permitida"
  | "sin_2fa"
  | "limite"
  | "clave"
  | "prohibido"
  | "inesperado";

export class ErrorFuente extends Error {
  constructor(
    public readonly codigo: CodigoErrorFuente,
    /** Datos extra según el código. */
    public readonly detalle: { versionActual?: number; problemas?: Problema[] } = {},
  ) {
    super(`Error de la fuente de datos: ${codigo}`);
    this.name = "ErrorFuente";
  }
}

/**
 * Errores que puede devolver «el servidor» a la interfaz, con un código estable.
 * La interfaz decide el mensaje según el código (no según un texto del servidor).
 * Equivalencias con la API de administración (doc 05 y doc 26 §6):
 *   version → 412 · estado → 409 · validacion → 422 · fecha_proxima → 422 publish_at_too_soon
 *   no_existe → 404 · confianza → 422 trust_required · url_no_permitida → 422 ssrf_blocked / host_blocked
 *   servidor_desactivado → 403 server_disabled (el titular lo desactivó para todos)
 *   servidor_no_valido → 422 server_check_failed (al dar de alta: no responde, rechaza su token o no es de cola;
 *     `detalle.campo` dice qué dato está mal y `detalle.motivo` por qué)
 *   medio_no_aceptado → 422 media_not_accepted (al aprobar, el archivo ya no cumple lo que Instagram acepta)
 *   sin_2fa → 422 (la persona no tiene 2FA) · prohibido → 403 (no se puede tocar al titular)
 *   clave → 403 (la contraseña que confirma una acción delicada no es correcta)
 *   limite → 409 (tope de invitaciones pendientes o de reenvíos)
 *   no_autenticado → 401 (sin sesión o caducada) · demasiadas_peticiones → 429 (con Retry-After)
 *   cuenta_suspendida → 403 account_suspended · baja_pendiente → 403 deletion_pending · contenido_bloqueado → 422 content_blocked
 *   ya_registrado / correo_bloqueado / invitacion_existente → 409 already_registered / email_blocked /
 *     invitation_exists (solo al invitar: el titular sí puede saber por qué)
 *   baja_no_disponible → 409 deletion_blocked_by_penalty (quien tiene o tuvo una penalización no se da de baja solo)
 *   invitacion_invalida / menor → 422 invalid_invitation / underage (solo el registro)
 *   red → no se pudo conectar · servidor → 5xx (incl. upstream_error) · respuesta_invalida → el servidor
 *   respondió con una forma que no cumple el contrato (Zod)
 *   inesperado → cualquier otro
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
  | "servidor_desactivado"
  | "pausa_general"
  | "medio_no_aceptado"
  | "servidor_no_valido"
  | "sin_2fa"
  | "limite"
  | "clave"
  | "prohibido"
  | "no_autenticado"
  | "demasiadas_peticiones"
  | "cuenta_suspendida"
  | "baja_pendiente"
  | "contenido_bloqueado"
  | "invitacion_invalida"
  | "invitacion_bloqueada"
  | "menor"
  | "ya_registrado"
  | "baja_no_disponible"
  | "correo_bloqueado"
  | "invitacion_existente"
  | "red"
  | "acceso_caducado"
  | "servidor"
  | "respuesta_invalida"
  | "inesperado";

export class ErrorFuente extends Error {
  constructor(
    public readonly codigo: CodigoErrorFuente,
    /** Datos extra según el código. */
    public readonly detalle: {
      versionActual?: number;
      problemas?: Problema[];
      /** Con `demasiadas_peticiones`: segundos que indica el servidor (Retry-After). */
      esperarSegundos?: number;
      /** Con `invitacion_invalida`: intentos que quedan antes de bloquear la invitación. */
      intentosRestantes?: number;
      /** Con `demasiadas_peticiones` en el acceso: intentos fallidos seguidos de la cuenta. */
      intentosFallidos?: number;
      /** Identificador de la petición (X-Request-Id / request_id) para citarlo al pedir soporte. */
      idPeticion?: string;
      /** Con `servidor_no_valido`, `url_no_permitida`, `confianza` y `limite`: el dato que está mal (`url`, `token`, `mcp_url`, `mcp_token`) y el motivo. */
      campo?: string;
      motivo?: string;
      /**
       * Con `correo_bloqueado` y SOLO si quien invita es el titular (BE-16 bis): la categoría del bloqueo y la fecha
       * (AAAA-MM-DD). Es la detección: si está, la pantalla ofrece levantar el bloqueo; si no, no hay botón.
       */
      bloqueo?: { categoria: string; desde: string };
    } = {},
  ) {
    super(`Error de la fuente de datos: ${codigo}`);
    this.name = "ErrorFuente";
  }
}

/**
 * Errors "the server" can return to the interface, with a stable code.
 * The interface chooses the message from the code (not from a server text).
 * Equivalences with the administration API:
 *   version → 412 · estado → 409 · validacion → 422 · fecha_proxima → 422 publish_at_too_soon
 *   no_existe → 404 · confianza → 422 trust_required · url_no_permitida → 422 ssrf_blocked / host_blocked
 *   servidor_desactivado → 403 server_disabled (the owner disabled it for everybody)
 *   servidor_no_valido → 422 server_check_failed (when registering: it does not respond, rejects its token or has no queue;
 *     `detalle.campo` says which value is wrong and `detalle.motivo` why)
 *   medio_no_aceptado → 422 media_not_accepted (on approving, the file no longer meets what Instagram accepts)
 *   sin_2fa → 422 (the person has no 2FA) · prohibido → 403 (the owner cannot be touched)
 *   clave → 403 (the password confirming a sensitive action is wrong)
 *   limite → 409 (cap of pending invitations or resends)
 *   no_autenticado → 401 (no session or expired) · demasiadas_peticiones → 429 (with Retry-After)
 *   cuenta_suspendida → 403 account_suspended · baja_pendiente → 403 deletion_pending · contenido_bloqueado → 422 content_blocked
 *   ya_registrado / correo_bloqueado / invitacion_existente → 409 already_registered / email_blocked /
 *     invitation_exists (only when inviting: the owner can know why)
 *   baja_no_disponible → 409 deletion_blocked_by_penalty (whoever has or had a penalty cannot delete themself)
 *   invitacion_invalida / menor → 422 invalid_invitation / underage (sign-up only)
 *   red → could not connect · servidor → 5xx (incl. upstream_error) · respuesta_invalida → the server
 *   responded with a shape that breaks the contract (Zod)
 *   inesperado → anything else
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
    /** Extra data depending on the code. */
    public readonly detalle: {
      versionActual?: number;
      problemas?: Problema[];
      /** With `demasiadas_peticiones`: seconds indicated by the server (Retry-After). */
      esperarSegundos?: number;
      /** With `invitacion_invalida`: attempts left before the invitation is blocked. */
      intentosRestantes?: number;
      /** With `demasiadas_peticiones` on sign-in: consecutive failed attempts of the account. */
      intentosFallidos?: number;
      /** Request identifier (X-Request-Id / request_id) to quote when asking for support. */
      idPeticion?: string;
      /** With `servidor_no_valido`, `url_no_permitida`, `confianza` and `limite`: the wrong value (`url`, `token`, `mcp_url`, `mcp_token`) and the reason. */
      campo?: string;
      motivo?: string;
      /**
       * With `correo_bloqueado` and ONLY if the inviter is the owner: the block's category and date
       * (YYYY-MM-DD). It is the detection: if present, the screen offers to lift the block; if not, there is no button.
       */
      bloqueo?: { categoria: string; desde: string };
    } = {},
  ) {
    super(`Error de la fuente de datos: ${codigo}`);
    this.name = "ErrorFuente";
  }
}

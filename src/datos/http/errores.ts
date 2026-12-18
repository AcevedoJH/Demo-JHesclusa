/**
 * Translates the API's error response (RFC 9457 "problem details" format) into an
 * `ErrorFuente` with a stable interface code. It is a PURE function (no network): it is tested on its own.
 *
 * Rule: the server's `code` comes first (stable); if we do not know it, the HTTP status decides.
 * The server's text is never shown to the user: the interface uses its own text
 * according to the code (so no details leak and it works in ES and EN).
 */
import { ErrorFuente, type CodigoErrorFuente } from "../errores";
import type { Problema } from "@/lib/reglasPublicacion";

/** Server error body (only the fields we use). */
export interface ProblemaServidor {
  code?: string;
  request_id?: string;
  current_version?: number;
  attempts_left?: number;
  failed_attempts?: number;
  /** On a `409 email_blocked` to the owner. */
  blocked_category?: string;
  blocked_since?: string;
  errors?: { field?: string; code?: string; message?: string }[];
}

/** Server codes → interface code. */
const POR_CODIGO: Record<string, CodigoErrorFuente> = {
  unauthenticated: "no_autenticado",
  forbidden: "prohibido",
  owner_immutable: "prohibido",
  two_factor_required: "prohibido",
  account_suspended: "cuenta_suspendida",
  deletion_pending: "baja_pendiente",
  not_found: "no_existe",
  validation_failed: "validacion",
  invalid_code: "validacion",
  publish_at_too_soon: "fecha_proxima",
  version_conflict: "version",
  precondition_failed: "version",
  already_processed: "estado",
  invalid_state: "estado",
  conflict: "estado",
  server_disconnected: "estado",
  paused: "pausa_general",
  rate_limited: "demasiadas_peticiones",
  invalid_invitation: "invitacion_invalida",
  invitation_locked: "invitacion_bloqueada",
  underage: "menor",
  already_registered: "ya_registrado",
  deletion_blocked_by_penalty: "baja_no_disponible",
  email_blocked: "correo_bloqueado",
  invitation_exists: "invitacion_existente",
  trust_required: "confianza",
  media_not_accepted: "medio_no_aceptado",
  server_check_failed: "servidor_no_valido",
  reauth_required: "clave",
  already_exists: "estado",
  host_blocked: "url_no_permitida",
  server_disabled: "servidor_desactivado",
  ssrf_blocked: "url_no_permitida",
  content_blocked: "contenido_bloqueado",
  invalid_password: "clave",
  reauth_failed: "clave",
  two_factor_missing: "sin_2fa",
  limit_reached: "limite",
  upstream_error: "servidor",
  internal_error: "servidor",
};

/** Field name in the API → field name in the interface. */
const CAMPO_DE_API: Record<string, Problema["campo"]> = {
  caption: "texto",
  alt_text: "textoAlt",
  publish_at: "publicarEn",
};

/** If the server gives no known `code`, the HTTP status decides. */
function porEstado(estado: number): CodigoErrorFuente {
  if (estado === 401) return "no_autenticado";
  if (estado === 403) return "prohibido";
  if (estado === 404) return "no_existe";
  if (estado === 409) return "estado";
  if (estado === 412) return "version";
  if (estado === 422) return "validacion";
  if (estado === 429) return "demasiadas_peticiones";
  if (estado >= 500) return "servidor";
  return "inesperado";
}

/** Seconds of a numeric `Retry-After` (dates are not used); null if absent or invalid. */
export function segundosDeRetryAfter(valor: string | null): number | null {
  if (valor === null) return null;
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? Math.ceil(n) : null;
}

/** Builds the interface error from the status, the body (if any) and the useful headers. */
export function traducirError(
  estado: number,
  problema: ProblemaServidor | null,
  cabeceras: { retryAfter?: string | null; idPeticion?: string | null } = {},
): ErrorFuente {
  const codigoServidor = problema?.code;
  const codigo =
    (codigoServidor !== undefined ? POR_CODIGO[codigoServidor] : undefined) ?? porEstado(estado);

  // Only errors of the fields the inbox knows how to show are carried over (the rest are ignored).
  const problemas: Problema[] = [];
  for (const e of problema?.errors ?? []) {
    const campo = e.field !== undefined ? CAMPO_DE_API[e.field] : undefined;
    if (campo) problemas.push({ campo, mensaje: e.code ?? e.message ?? "" });
  }
  const espera = segundosDeRetryAfter(cabeceras.retryAfter ?? null);
  const idPeticion = problema?.request_id ?? cabeceras.idPeticion ?? undefined;

  return new ErrorFuente(codigo, {
    ...(problema?.current_version !== undefined ? { versionActual: problema.current_version } : {}),
    ...(problemas.length > 0 ? { problemas } : {}),
    ...(problema?.attempts_left !== undefined ? { intentosRestantes: problema.attempts_left } : {}),
    ...(problema?.failed_attempts !== undefined
      ? { intentosFallidos: problema.failed_attempts }
      : {}),
    ...(codigo === "demasiadas_peticiones" && espera !== null ? { esperarSegundos: espera } : {}),
    // `validacion` too: a multipurpose module's configuration says WHICH field fails (`tg_chat`…) and why;
    // without this the screen showed "The value of «» is not valid" without naming the field.
    ...(["servidor_no_valido", "url_no_permitida", "confianza", "limite", "validacion"].includes(
      codigo,
    ) && problema?.errors?.[0]
      ? {
          ...(problema.errors[0].field !== undefined ? { campo: problema.errors[0].field } : {}),
          ...(problema.errors[0].code !== undefined ? { motivo: problema.errors[0].code } : {}),
        }
      : {}),
    ...(codigo === "correo_bloqueado" &&
    typeof problema?.blocked_category === "string" &&
    typeof problema.blocked_since === "string"
      ? { bloqueo: { categoria: problema.blocked_category, desde: problema.blocked_since } }
      : {}),
    ...(idPeticion !== undefined ? { idPeticion } : {}),
  });
}

/**
 * Traduce la respuesta de error de la API (doc 15 §5, formato «problem details» RFC 9457) a un
 * `ErrorFuente` con un código estable de la interfaz. Es una función PURA (sin red): se prueba sola.
 *
 * Regla: primero manda el `code` del servidor (estable); si no lo conocemos, se decide por el
 * estado HTTP. Nunca se muestra al usuario el texto del servidor: la interfaz usa su propio texto
 * según el código (así no se filtran detalles y sirve en ES y EN).
 */
import { ErrorFuente, type CodigoErrorFuente } from "../errores";
import type { Problema } from "@/lib/reglasPublicacion";

/** Cuerpo de error del servidor (solo los campos que usamos). */
export interface ProblemaServidor {
  code?: string;
  request_id?: string;
  current_version?: number;
  attempts_left?: number;
  failed_attempts?: number;
  /** En un `409 email_blocked` al titular (BE-16 bis). */
  blocked_category?: string;
  blocked_since?: string;
  errors?: { field?: string; code?: string; message?: string }[];
}

/** Códigos del servidor (doc 15 §5 y MCP) → código de la interfaz. */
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

/** Nombre del campo en la API → nombre del campo en la interfaz. */
const CAMPO_DE_API: Record<string, Problema["campo"]> = {
  caption: "texto",
  alt_text: "textoAlt",
  publish_at: "publicarEn",
};

/** Si el servidor no da un `code` conocido, se decide por el estado HTTP. */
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

/** Segundos de un `Retry-After` numérico (las fechas no se usan); null si no hay o no es válido. */
export function segundosDeRetryAfter(valor: string | null): number | null {
  if (valor === null) return null;
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? Math.ceil(n) : null;
}

/** Construye el error de la interfaz a partir del estado, el cuerpo (si lo hay) y las cabeceras útiles. */
export function traducirError(
  estado: number,
  problema: ProblemaServidor | null,
  cabeceras: { retryAfter?: string | null; idPeticion?: string | null } = {},
): ErrorFuente {
  const codigoServidor = problema?.code;
  const codigo =
    (codigoServidor !== undefined ? POR_CODIGO[codigoServidor] : undefined) ?? porEstado(estado);

  // Solo se trasladan los errores de los campos que la bandeja sabe mostrar (los demás se ignoran).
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
    // `validacion` también: la configuración de un módulo multiuso dice QUÉ campo falla (`tg_chat`…) y por qué;
    // sin esto la pantalla mostraba «El valor de «» no es válido» sin nombrar el campo.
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

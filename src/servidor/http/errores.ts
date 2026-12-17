/**
 * Errores de la API en formato RFC 9457 («problem details»), doc 15 §5 y doc 30 §4.
 * La interfaz decide qué mostrar por el `code` (estable) y NUNCA enseña el texto del servidor.
 */

export interface ExtrasError {
  /** Errores por campo en un `validation_failed`. */
  errors?: { field: string; code: string }[];
  /** Segundos que debe esperar el cliente (se envía también como cabecera `Retry-After`). */
  retryAfter?: number;
  attemptsLeft?: number;
  /** En un 429 de acceso: cuántos intentos fallidos seguidos lleva la cuenta (la interfaz lo dice junto a la cuenta atrás). */
  failedAttempts?: number;
  /** Versión actual en un `412 version_conflict` (el cliente recarga y avisa). */
  currentVersion?: number;
  /** En un `409 limit_reached`: qué tope se alcanzó (`pending_invitations`, `active_users`, `resends`…). */
  limit?: string;
  /**
   * En un `409 email_blocked` y SOLO para el titular (BE-16 bis): por qué y desde cuándo está bloqueado el correo.
   * Es la «detección»: si viene, la pantalla de invitar ofrece levantar el bloqueo; si no viene, no hay botón.
   */
  blocked?: { category: string; since: string };
}

/** Un error «esperado» que se contesta al cliente con su estado HTTP y su `code`. */
export class ErrorHttp extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly extras: ExtrasError = {},
  ) {
    super(code);
    this.name = "ErrorHttp";
  }
}

/** Atajos con el estado correcto para los errores más habituales. */
export const noAutenticado = () => new ErrorHttp(401, "unauthenticated");
export const prohibido = (code = "forbidden") => new ErrorHttp(403, code);
export const noEncontrado = () => new ErrorHttp(404, "not_found");
export const validacion = (errors: { field: string; code: string }[] = []) =>
  new ErrorHttp(422, "validation_failed", { errors });
export const errorDelServidorDeOrigen = () => new ErrorHttp(502, "upstream_error");
export const demasiadasPeticiones = (retryAfter: number, failedAttempts?: number) =>
  new ErrorHttp(429, "rate_limited", {
    retryAfter,
    ...(failedAttempts !== undefined ? { failedAttempts } : {}),
  });

const TITULOS: Record<number, string> = {
  400: "Petición incorrecta",
  401: "No autenticado",
  403: "Prohibido",
  404: "No encontrado",
  409: "Conflicto",
  405: "Método no permitido",
  412: "Versión desactualizada",
  413: "Petición demasiado grande",
  422: "Datos no válidos",
  429: "Demasiadas peticiones",
  500: "Error interno",
  501: "No implementado",
  502: "Error del servidor de origen",
  503: "Servicio no disponible",
};

/** Construye la respuesta de error (`application/problem+json`). */
export function respuestaError(error: ErrorHttp, requestId: string): Response {
  const cuerpo: Record<string, unknown> = {
    type: "about:blank",
    title: TITULOS[error.status] ?? "Error",
    status: error.status,
    code: error.code,
    request_id: requestId,
  };
  if (error.extras.errors) cuerpo.errors = error.extras.errors;
  if (error.extras.attemptsLeft !== undefined) cuerpo.attempts_left = error.extras.attemptsLeft;
  if (error.extras.failedAttempts !== undefined)
    cuerpo.failed_attempts = error.extras.failedAttempts;
  if (error.extras.currentVersion !== undefined)
    cuerpo.current_version = error.extras.currentVersion;
  if (error.extras.limit !== undefined) cuerpo.limit = error.extras.limit;
  if (error.extras.blocked !== undefined) {
    cuerpo.blocked_category = error.extras.blocked.category;
    cuerpo.blocked_since = error.extras.blocked.since;
  }
  const cabeceras = new Headers({
    "content-type": "application/problem+json",
    "cache-control": "no-store",
    "x-request-id": requestId,
  });
  if (error.extras.retryAfter !== undefined) {
    cabeceras.set("retry-after", String(Math.ceil(error.extras.retryAfter)));
  }
  return new Response(JSON.stringify(cuerpo), { status: error.status, headers: cabeceras });
}

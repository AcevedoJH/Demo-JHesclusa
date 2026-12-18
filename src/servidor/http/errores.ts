/**
 * API errors in RFC 9457 format ("problem details").
 * The interface decides what to show from the (stable) `code` and NEVER shows the server's text.
 */

export interface ExtrasError {
  /** Per-field errors in a `validation_failed`. */
  errors?: { field: string; code: string }[];
  /** Seconds the client must wait (also sent as the `Retry-After` header). */
  retryAfter?: number;
  attemptsLeft?: number;
  /** On a sign-in 429: how many failed attempts in a row the account has (the interface shows it next to the countdown). */
  failedAttempts?: number;
  /** Current version in a `412 version_conflict` (the client reloads and warns). */
  currentVersion?: number;
  /** In a `409 limit_reached`: which cap was reached (`pending_invitations`, `active_users`, `resends`…). */
  limit?: string;
  /**
   * In a `409 email_blocked` and ONLY for the owner: why and since when the email is blocked.
   * It is the "detection": if it comes, the invite screen offers lifting the block; if it does not, there is no button.
   */
  blocked?: { category: string; since: string };
}

/** An "expected" error answered to the client with its HTTP status and its `code`. */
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

/** Shortcuts with the right status for the most common errors. */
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

/** Builds the error response (`application/problem+json`). */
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

/**
 * Server LOG: the ONLY place from which the code writes to standard output.
 *
 * Why it exists: what is written to logs ends up in `docker compose logs`, in backups and, sometimes, pasted into a
 * chat to ask for help. A log is NOT a safe place for personal data or secrets. Here it is guaranteed, by
 * construction, that even if someone carelessly adds `error: e.message` (which may carry a connection string,
 * a token in a URL or an email), it comes out MASKED. It is a safety net: the rule remains not to put sensitive
 * data in the log (only metadata: the kind of failure, a code, an HTTP status).
 *
 * What is masked (in ANY log text):
 *   - credentials inside a URL (`postgres://user:password@host` → `postgres://[hidden]@host`);
 *   - JWTs, `Bearer …` and `Basic …` headers;
 *   - email addresses;
 *   - IP addresses (v4 and v6);
 *   - long strings that look like secrets (≥ 24 characters with letters AND digits: hex, base64, tokens);
 *   - the VALUE of any field whose key sounds like a secret (`password`, `token`, `secret`, `clave`, `cookie`…).
 * Texts are shortened to 300 characters. UUIDs (e.g. `request_id`) are respected: they are not secrets and serve to
 * follow a request.
 */

const MAX_TEXTO = 300;
const OCULTO = "[oculto]";

/** Keys whose value must never come out, whatever it is. */
const CLAVE_SENSIBLE =
  /pass(word)?|clave|secret|token|authorization|cookie|api[-_]?key|credential|signature|firma|email|correo|\bip\b/i;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Masks the sensitive parts of free text. Always returns a text of at most `MAX_TEXTO` characters. */
export function redactar(texto: string): string {
  let t = texto
    // credentials in a URL: scheme://user:password@
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, `$1${OCULTO}@`)
    // JWT (three base64url blocks separated by dots, starting with eyJ)
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, OCULTO)
    // Authorization: Bearer xxx / Basic xxx
    .replace(/\b(bearer|basic)\s+[\w.~+/=-]+/gi, `$1 ${OCULTO}`)
    // emails
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, OCULTO)
    // IPv4
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, OCULTO)
    // IPv6: full form (8 groups) or abbreviated with "::". It does not confuse times such as 12:04:27.
    .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])/gi, OCULTO)
    .replace(/(?<![\w:])[0-9a-f:]*[0-9a-f]?::[0-9a-f:]*(?![\w:])/gi, OCULTO);
  // Long strings with letters and digits (hex, base64, tokens). UUIDs and snake_case text without digits are respected.
  t = t.replace(/[A-Za-z0-9+/_=-]{24,}/g, (m) =>
    UUID.test(m) || !/\d/.test(m) || !/[A-Za-z]/.test(m) ? m : OCULTO,
  );
  return t.length > MAX_TEXTO ? `${t.slice(0, MAX_TEXTO)}…` : t;
}

/** Applies `redactar` to every text in a value (recursively) and hides fields with a sensitive key. */
export function limpiar(valor: unknown, clave = "", profundidad = 0): unknown {
  if (CLAVE_SENSIBLE.test(clave)) return OCULTO;
  if (typeof valor === "string") return redactar(valor);
  if (valor === null || typeof valor === "number" || typeof valor === "boolean") return valor;
  if (profundidad > 4) return OCULTO;
  if (Array.isArray(valor))
    return valor.slice(0, 20).map((v) => limpiar(v, clave, profundidad + 1));
  if (typeof valor === "object") {
    const salida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      salida[k] = limpiar(v, k, profundidad + 1);
    }
    return salida;
  }
  return OCULTO; // functions, symbols, bigint…
}

/** One JSON line with the fields already cleaned. */
function linea(campos: Record<string, unknown>): string {
  return JSON.stringify(limpiar(campos));
}

/** Logs an error. ALWAYS use this, never a bare `console.error` (a test enforces it). */
export function registrarError(campos: Record<string, unknown>): void {
  console.error(linea({ nivel: "error", ...campos }));
}

/** Logs a warning (something odd that is not an error). */
export function registrarAviso(campos: Record<string, unknown>): void {
  console.warn(linea({ nivel: "aviso", ...campos }));
}

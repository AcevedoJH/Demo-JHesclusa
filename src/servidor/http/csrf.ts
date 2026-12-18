/**
 * CSRF protection. Two defences at once:
 *
 *  1. Signed "double-submit" TOKEN: `GET /csrf` sets a random cookie and returns a token that is
 *     the HMAC of that value with a server secret. Requests that modify data (POST/PUT/PATCH/
 *     DELETE) must send the token in `X-CSRF-Token`. A web page from another domain can neither read the cookie
 *     nor compute the token.
 *  2. ORIGIN CHECK: if the request carries `Origin`, it must be the panel's. If it does not, the
 *     browser must have marked the request as same-site (`Sec-Fetch-Site`).
 *
 * On top of that, the session cookie is `SameSite=Lax`, which already stops most attacks.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function nombreCookieCsrf(produccion: boolean): string {
  // The __Host- prefix forces the browser to accept it only over HTTPS and without a domain (more secure).
  return produccion ? "__Host-jah-csrf" : "jah-csrf";
}

/** New value for the CSRF cookie. */
export function nuevoValorCsrf(): string {
  return randomBytes(32).toString("base64url");
}

/** The token handed to the client for a given cookie value. */
export function tokenCsrf(secreto: string, valorCookie: string): string {
  return createHmac("sha256", secreto).update(`csrf:${valorCookie}`).digest("base64url");
}

/** Reads a specific cookie from the `Cookie` header. */
export function leerCookie(cabeceraCookie: string | null, nombre: string): string | null {
  if (!cabeceraCookie) return null;
  for (const trozo of cabeceraCookie.split(";")) {
    const i = trozo.indexOf("=");
    if (i > 0 && trozo.slice(0, i).trim() === nombre) return trozo.slice(i + 1).trim();
  }
  return null;
}

/** Constant-time comparison (does not reveal how many characters match). */
function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function tokenCsrfValido(
  secreto: string,
  valorCookie: string | null,
  tokenRecibido: string | null,
): boolean {
  if (!valorCookie || !tokenRecibido) return false;
  return iguales(tokenCsrf(secreto, valorCookie), tokenRecibido);
}

/** Does the request come from the panel itself? (`origenPermitido` = `new URL(APP_URL).origin`). */
export function origenValido(req: Request, origenPermitido: string): boolean {
  const origen = req.headers.get("origin");
  if (origen) return origen === origenPermitido;
  const sitio = req.headers.get("sec-fetch-site");
  // No Origin: accepted only if the browser says it is same-site (or a direct navigation).
  return sitio === "same-origin" || sitio === "none";
}

export const METODOS_QUE_MODIFICAN = new Set(["POST", "PUT", "PATCH", "DELETE"]);

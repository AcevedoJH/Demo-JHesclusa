/**
 * Protección CSRF (doc 06, doc 30 §2). Dos defensas a la vez:
 *
 *  1. TOKEN «doble envío» firmado: `GET /csrf` pone una cookie aleatoria y devuelve un token que es
 *     la HMAC de ese valor con un secreto del servidor. Las peticiones que modifican (POST/PUT/PATCH/
 *     DELETE) deben enviar el token en `X-CSRF-Token`. Una web de otro dominio no puede leer la cookie
 *     ni calcular el token.
 *  2. COMPROBACIÓN DE ORIGEN: si la petición trae `Origin`, debe ser el del panel. Si no lo trae, el
 *     navegador debe haber marcado la petición como del mismo sitio (`Sec-Fetch-Site`).
 *
 * Además, la cookie de sesión es `SameSite=Lax`, que ya frena la mayoría de ataques.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function nombreCookieCsrf(produccion: boolean): string {
  // El prefijo __Host- obliga al navegador a aceptarla solo por HTTPS y sin dominio (más seguro).
  return produccion ? "__Host-jah-csrf" : "jah-csrf";
}

/** Valor nuevo para la cookie CSRF. */
export function nuevoValorCsrf(): string {
  return randomBytes(32).toString("base64url");
}

/** El token que se entrega al cliente para un valor de cookie dado. */
export function tokenCsrf(secreto: string, valorCookie: string): string {
  return createHmac("sha256", secreto).update(`csrf:${valorCookie}`).digest("base64url");
}

/** Lee una cookie concreta de la cabecera `Cookie`. */
export function leerCookie(cabeceraCookie: string | null, nombre: string): string | null {
  if (!cabeceraCookie) return null;
  for (const trozo of cabeceraCookie.split(";")) {
    const i = trozo.indexOf("=");
    if (i > 0 && trozo.slice(0, i).trim() === nombre) return trozo.slice(i + 1).trim();
  }
  return null;
}

/** Comparación en tiempo constante (no revela cuántos caracteres coinciden). */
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

/** ¿La petición viene del propio panel? (`origenPermitido` = `new URL(APP_URL).origin`). */
export function origenValido(req: Request, origenPermitido: string): boolean {
  const origen = req.headers.get("origin");
  if (origen) return origen === origenPermitido;
  const sitio = req.headers.get("sec-fetch-site");
  // Sin Origin: se acepta solo si el navegador dice que es del mismo sitio (o una navegación directa).
  return sitio === "same-origin" || sitio === "none";
}

export const METODOS_QUE_MODIFICAN = new Set(["POST", "PUT", "PATCH", "DELETE"]);

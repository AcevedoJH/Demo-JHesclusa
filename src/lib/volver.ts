/**
 * "Return after signing in": from the home page or a tutorial one can link to a panel screen. If the
 * person has no session, they go to `/login?volver=/route` and, on signing in, land on that screen (otherwise, on the inbox).
 *
 * Only INTERNAL routes are accepted (they start with "/", not "//", without "\", without a scheme) and never the sign-in itself: this way
 * `volver` cannot be used to send anybody to another site (open redirect).
 */
const POR_DEFECTO = "/inbox";

export function rutaVolverSegura(valor: string | null | undefined): string {
  if (!valor || valor.length > 200) return POR_DEFECTO;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.includes("\\")) return POR_DEFECTO;
  if (/[\u0000-\u001f]/.test(valor)) return POR_DEFECTO;
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(valor)) return POR_DEFECTO;
  return valor;
}

/** Destination after signing in, read from the current address (in the browser only). */
export function destinoTrasLogin(): string {
  if (typeof window === "undefined") return POR_DEFECTO;
  return rutaVolverSegura(new URLSearchParams(window.location.search).get("volver"));
}

/** Link to a panel screen: direct if there is a session; otherwise, it goes through sign-in and comes back. */
export function enlaceAlPanel(ruta: string, autenticado: boolean): string {
  return autenticado ? ruta : `/login?volver=${encodeURIComponent(ruta)}`;
}

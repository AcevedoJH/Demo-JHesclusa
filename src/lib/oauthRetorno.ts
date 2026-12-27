/**
 * Connecting an application (ChatGPT…) through OAuth, browser side.
 *
 * When the application asks for access and the person has NO session, the server sends them to `/login?<signed request>`.
 * After signing in the request must be resumed. The signature expires in 1 minute (and 2FA may take longer), so it is NOT
 * reused: access is requested again with the ORIGINAL parameters, and the server signs a new one and leads to `/consent`.
 *
 * Only the parameters in the list below are copied, and the target is always OUR `/api/auth/oauth2/authorize` route:
 * nothing in the address can send you elsewhere (no open redirect).
 */

/** The only parameters of an OAuth request that are sent again (no `sig`, `exp` or `ba_*`). */
const PARAMETROS = [
  "response_type",
  "client_id",
  "redirect_uri",
  "scope",
  "state",
  "code_challenge",
  "code_challenge_method",
  "resource",
] as const;

const RUTA_AUTORIZAR = "/api/auth/oauth2/authorize";
const MAX_VALOR = 2048;

/** Is the current address (`?…`) a pending OAuth request? Returns the clean parameters, or `null`. */
export function peticionOauthPendiente(busqueda: string): URLSearchParams | null {
  const q = new URLSearchParams(busqueda);
  if (q.get("response_type") !== "code" || !q.get("client_id") || !q.get("resource")) return null;
  const limpia = new URLSearchParams();
  for (const nombre of PARAMETROS) {
    const valor = q.get(nombre);
    if (valor !== null && valor.length <= MAX_VALOR) limpia.set(nombre, valor);
  }
  return limpia;
}

/** Address (on this same site) where the request is resumed after signing in. */
export function destinoReanudarOauth(busqueda: string): string | null {
  const p = peticionOauthPendiente(busqueda);
  return p ? `${RUTA_AUTORIZAR}?${p.toString()}` : null;
}

/** Only goes back to the application over http(s): no `javascript:` or odd schemes. */
export function retornoSeguro(direccion: string): boolean {
  try {
    const u = new URL(direccion);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

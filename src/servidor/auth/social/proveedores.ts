/**
 * The three real providers: Google, Microsoft and GitHub.
 *
 * Standard "authorization code" flow with PKCE. MINIMAL scopes (identity and email; never contacts, files
 * or repositories). The server exchanges the code for an access *token* only to ask "who are you?" and then
 * discards it: it is not stored, not logged and does not leave this function.
 *
 * `fetch` is received from outside so it can be tested without a network. A provider only exists if BOTH its secrets are
 * configured (`OAUTH_<PROVIDER>_CLIENT_ID` and `..._CLIENT_SECRET`): so they are enabled one at a time.
 */
import {
  ErrorProveedor,
  type IdentidadExterna,
  type ParametrosAutorizacion,
  type ParametrosIntercambio,
  type ProveedorAcceso,
  type ProveedorOAuth,
  type RegistroProveedores,
} from "./tipos";

export interface Credenciales {
  clientId: string;
  clientSecret: string;
}

type Fetch = typeof fetch;

const ESPERA_MS = 10_000;

/** Asks the provider for something with a time limit; any failure is an `ErrorProveedor` with no details. */
async function pedirJson<T>(f: Fetch, url: string, init: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await f(url, { ...init, signal: AbortSignal.timeout(ESPERA_MS) });
  } catch {
    throw new ErrorProveedor("sin_respuesta");
  }
  if (!r.ok) throw new ErrorProveedor(`http_${r.status}`);
  try {
    return (await r.json()) as T;
  } catch {
    throw new ErrorProveedor("respuesta_no_valida");
  }
}

const formulario = (datos: Record<string, string>) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
  body: new URLSearchParams(datos).toString(),
});

/** Common exchange: the code for an access token (used only inside this function). */
async function tokenDeAcceso(
  f: Fetch,
  urlToken: string,
  c: Credenciales,
  p: ParametrosIntercambio,
): Promise<string> {
  const r = await pedirJson<{ access_token?: unknown }>(
    f,
    urlToken,
    formulario({
      grant_type: "authorization_code",
      code: p.codigo,
      redirect_uri: p.redirectUri,
      client_id: c.clientId,
      client_secret: c.clientSecret,
      code_verifier: p.codeVerifier,
    }),
  );
  if (typeof r.access_token !== "string" || r.access_token === "")
    throw new ErrorProveedor("sin_token");
  return r.access_token;
}

const minusculas = (x: unknown): string | null =>
  typeof x === "string" && x.includes("@") && x.length <= 320 ? x.trim().toLowerCase() : null;

const texto = (x: unknown, max = 100): string | null =>
  typeof x === "string" && x.trim() !== "" ? x.trim().slice(0, max) : null;

function urlConParametros(base: string, p: Record<string, string>): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  return u.toString();
}

/* ---------------------------------- Google ---------------------------------- */

export function crearGoogle(c: Credenciales, f: Fetch = fetch): ProveedorOAuth {
  return {
    id: "google",
    urlAutorizacion: (p: ParametrosAutorizacion) =>
      urlConParametros("https://accounts.google.com/o/oauth2/v2/auth", {
        client_id: c.clientId,
        redirect_uri: p.redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state: p.state,
        code_challenge: p.codeChallenge,
        code_challenge_method: "S256",
        prompt: "select_account",
      }),
    async identidad(p): Promise<IdentidadExterna> {
      const token = await tokenDeAcceso(f, "https://oauth2.googleapis.com/token", c, p);
      const u = await pedirJson<{
        sub?: unknown;
        email?: unknown;
        email_verified?: unknown;
        name?: unknown;
      }>(f, "https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { authorization: `Bearer ${token}` },
      });
      if (typeof u.sub !== "string" || u.sub === "") throw new ErrorProveedor("sin_identificador");
      return {
        proveedor: "google",
        idExterno: u.sub,
        correo: minusculas(u.email),
        correoVerificado: u.email_verified === true,
        nombre: texto(u.name),
      };
    },
  };
}

/* --------------------------------- Microsoft --------------------------------- */

export function crearMicrosoft(c: Credenciales, f: Fetch = fetch): ProveedorOAuth {
  return {
    id: "microsoft",
    urlAutorizacion: (p) =>
      urlConParametros("https://login.microsoftonline.com/common/oauth2/v2.0/authorize", {
        client_id: c.clientId,
        redirect_uri: p.redirectUri,
        response_type: "code",
        response_mode: "query",
        scope: "openid email profile",
        state: p.state,
        code_challenge: p.codeChallenge,
        code_challenge_method: "S256",
        prompt: "select_account",
      }),
    async identidad(p): Promise<IdentidadExterna> {
      const token = await tokenDeAcceso(
        f,
        "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        c,
        p,
      );
      const u = await pedirJson<{ sub?: unknown; email?: unknown; name?: unknown }>(
        f,
        "https://graph.microsoft.com/oidc/userinfo",
        { headers: { authorization: `Bearer ${token}` } },
      );
      if (typeof u.sub !== "string" || u.sub === "") throw new ErrorProveedor("sin_identificador");
      return {
        proveedor: "microsoft",
        idExterno: u.sub,
        correo: minusculas(u.email),
        // Microsoft does NOT guarantee that the email belongs to that person (the "nOAuth" flaw): it is never taken as verified.
        correoVerificado: false,
        nombre: texto(u.name),
      };
    },
  };
}

/* ---------------------------------- GitHub ---------------------------------- */

export function crearGithub(c: Credenciales, f: Fetch = fetch): ProveedorOAuth {
  const cabeceras = (token: string) => ({
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "user-agent": "JHesclusa", // GitHub rejects requests without a User-Agent
  });
  return {
    id: "github",
    urlAutorizacion: (p) =>
      urlConParametros("https://github.com/login/oauth/authorize", {
        client_id: c.clientId,
        redirect_uri: p.redirectUri,
        scope: "read:user user:email",
        state: p.state,
        code_challenge: p.codeChallenge,
        code_challenge_method: "S256",
      }),
    async identidad(p): Promise<IdentidadExterna> {
      const token = await tokenDeAcceso(f, "https://github.com/login/oauth/access_token", c, p);
      const u = await pedirJson<{ id?: unknown; name?: unknown; login?: unknown }>(
        f,
        "https://api.github.com/user",
        { headers: cabeceras(token) },
      );
      if (typeof u.id !== "number" && typeof u.id !== "string")
        throw new ErrorProveedor("sin_identificador");
      // The verified email comes from the list of emails: only the PRIMARY and VERIFIED one counts.
      const correos = await pedirJson<{ email?: unknown; primary?: unknown; verified?: unknown }[]>(
        f,
        "https://api.github.com/user/emails",
        { headers: cabeceras(token) },
      );
      const principal = Array.isArray(correos)
        ? correos.find((e) => e.primary === true && e.verified === true)
        : undefined;
      return {
        proveedor: "github",
        idExterno: String(u.id),
        correo: minusculas(principal?.email),
        correoVerificado: principal !== undefined && minusculas(principal.email) !== null,
        nombre: texto(u.name) ?? texto(u.login),
      };
    },
  };
}

/* ------------------------------ Registry of active providers ------------------------------ */

const FABRICAS: Record<ProveedorAcceso, (c: Credenciales, f: Fetch) => ProveedorOAuth> = {
  google: crearGoogle,
  microsoft: crearMicrosoft,
  github: crearGithub,
};

/** Registry with the providers that have credentials; the rest stay disabled. */
export function crearRegistro(
  credenciales: Partial<Record<ProveedorAcceso, Credenciales>>,
  f: Fetch = fetch,
): RegistroProveedores {
  const activos = new Map<ProveedorAcceso, ProveedorOAuth>();
  for (const id of Object.keys(FABRICAS) as ProveedorAcceso[]) {
    const c = credenciales[id];
    if (c?.clientId && c.clientSecret) activos.set(id, FABRICAS[id](c, f));
  }
  return {
    obtener: (id) => activos.get(id as ProveedorAcceso) ?? null,
    activos: () => [...activos.keys()],
  };
}

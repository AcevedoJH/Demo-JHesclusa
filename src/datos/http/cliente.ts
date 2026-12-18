/**
 * HTTP client of the panel's API. A single piece makes ALL the calls, so the common
 * rules live in one place:
 *  - the response is validated with ZOD at the boundary (if it breaks the contract → `respuesta_invalida`),
 *  - server errors (401/403/404/409/412/422/429/5xx and network failures) are translated to
 *    `ErrorFuente` with a stable code (see `errores.ts`),
 *  - security and concurrency headers: `X-CSRF-Token` on what modifies, `If-Match` with the
 *    version the person saw, `Idempotency-Key` on what must not be repeated,
 *  - the session travels in a `__Host-` cookie (HttpOnly): the interface never sees nor stores credentials.
 * None of this is used with the sample source; it is what gets plugged in with the real backend.
 */
import type { ZodType } from "zod";
import { ErrorFuente } from "../errores";
import { traducirError, type ProblemaServidor } from "./errores";

export interface OpcionesCliente {
  /** API origin (by default, the same site: ""). */
  baseUrl?: string;
  /** Injectable `fetch` (in tests it is a network-free double). */
  fetch?: typeof fetch;
  /** How to get the CSRF token. By default, `GET /api/v1/csrf`. */
  obtenerCsrf?: () => Promise<string>;
  /** Called with each final error (after translating it): serves to react to 401 and suspended account. */
  alErrorGlobal?: (err: ErrorFuente) => void;
}

export type MetodoHttp = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface Peticion<T> {
  metodo: MetodoHttp;
  /** Path with the leading slash, e.g. `/api/v1/servers`. */
  ruta: string;
  consulta?: Record<string, string | number | boolean | undefined>;
  /** JSON body (only on POST/PUT/PATCH/DELETE). */
  cuerpo?: unknown;
  /** Version the person saw → `If-Match` header (optimistic concurrency). */
  version?: number;
  /** Adds `Idempotency-Key` so a retry does not repeat the action (approve, create token…). */
  idempotente?: boolean;
  /**
   * Request to ANOTHER service (the Forms Worker): no cookies, no CSRF token and without renewing it. That service's protection
   * is not the panel's session (reCAPTCHA and per-IP limits).
   */
  externa?: boolean;
  /** Zod schema of the response; `null` = no body is expected (204 or it is ignored). */
  esquema: ZodType<T> | null;
}

/** Internal signal: the CSRF token expired (403 `csrf_invalid`). It does not leave the client: it is renewed and retried once. */
class CsrfCaducado extends Error {}

export class ClienteApi {
  private csrf: string | null = null;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly pedirCsrf: () => Promise<string>;
  private readonly alErrorGlobal?: (err: ErrorFuente) => void;

  constructor(opciones: OpcionesCliente = {}) {
    this.baseUrl = opciones.baseUrl ?? "";
    // The browser's `fetch` (bound to globalThis so it does not lose its context).
    this.fetchFn = opciones.fetch ?? ((...args) => globalThis.fetch(...args));
    this.alErrorGlobal = opciones.alErrorGlobal;
    this.pedirCsrf = opciones.obtenerCsrf ?? (() => this.descargarCsrf());
  }

  /** Default CSRF token: the server provides it and it is kept in memory (never in storage). */
  private async descargarCsrf(): Promise<string> {
    const r = await this.enviar({ metodo: "GET", ruta: "/api/v1/csrf", esquema: null }, null);
    const cuerpo = (await r.json()) as { token?: unknown };
    if (typeof cuerpo.token !== "string" || cuerpo.token === "") {
      throw new ErrorFuente("respuesta_invalida");
    }
    return cuerpo.token;
  }

  /** Makes the request and returns the body already validated (or `undefined` if none was expected). */
  async pedir<T>(p: Peticion<T>): Promise<T> {
    try {
      return await this.pedirConCsrf(p);
    } catch (err) {
      if (err instanceof ErrorFuente) this.alErrorGlobal?.(err);
      throw err;
    }
  }

  private async pedirConCsrf<T>(p: Peticion<T>): Promise<T> {
    const modifica = p.metodo !== "GET";
    let reintentado = false;
    for (;;) {
      if (modifica && !p.externa && this.csrf === null) this.csrf = await this.pedirCsrf();
      try {
        const respuesta = await this.enviar(p, modifica && !p.externa ? this.csrf : null);
        return await this.leer(p, respuesta);
      } catch (err) {
        // An expired CSRF is renewed ONCE; any other error rises as is.
        if (err instanceof CsrfCaducado) {
          this.csrf = null;
          if (reintentado) throw new ErrorFuente("prohibido");
          reintentado = true;
          continue;
        }
        throw err;
      }
    }
  }

  /** Does the server respond on a normal route (without Access)? Any HTTP response will do: what matters is that there is a network. */
  private async hayRed(): Promise<boolean> {
    try {
      await this.fetchFn(`${this.baseUrl}/api/v1/me`, {
        method: "GET",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      return true;
    } catch {
      return false;
    }
  }

  /** Sends the request; if the server answers with an error, it translates and throws it. */
  private async enviar<T>(p: Peticion<T>, csrf: string | null): Promise<Response> {
    const url = new URL(this.baseUrl + p.ruta, "http://base.invalid");
    for (const [clave, valor] of Object.entries(p.consulta ?? {})) {
      if (valor !== undefined) url.searchParams.set(clave, String(valor));
    }
    const ruta =
      this.baseUrl === ""
        ? `${url.pathname}${url.search}`
        : `${this.baseUrl}${url.pathname}${url.search}`;

    const cabeceras: Record<string, string> = { Accept: "application/json" };
    if (p.cuerpo !== undefined) cabeceras["Content-Type"] = "application/json";
    if (csrf !== null) cabeceras["X-CSRF-Token"] = csrf;
    if (p.version !== undefined) cabeceras["If-Match"] = `"${p.version}"`;
    if (p.idempotente) cabeceras["Idempotency-Key"] = crypto.randomUUID();

    let respuesta: Response;
    try {
      respuesta = await this.fetchFn(ruta, {
        method: p.metodo,
        headers: cabeceras,
        // The session cookie travels by itself (same origin); the interface never touches it.
        credentials: p.externa ? "omit" : "same-origin",
        ...(p.cuerpo !== undefined ? { body: JSON.stringify(p.cuerpo) } : {}),
      });
    } catch {
      // No connection, DNS, CORS, server down…: there is no response to interpret.
      // Caveat: administration routes sit behind Cloudflare Access. If the Access session has expired,
      // Cloudflare redirects to its login (another domain) and the browser cuts it as a "network failure". It is told apart
      // by asking a normal route: if that one DOES respond, there is a network and what is missing is renewing access.
      if (!p.externa && url.pathname.startsWith("/api/v1/admin/") && (await this.hayRed()))
        throw new ErrorFuente("acceso_caducado");
      throw new ErrorFuente("red");
    }

    if (!respuesta.ok) {
      let problema: ProblemaServidor | null = null;
      try {
        problema = (await respuesta.json()) as ProblemaServidor;
        // The Forms Worker calls `error` what the panel calls `code`.
        const alias = (problema as { error?: unknown } | null)?.error;
        if (problema && problema.code === undefined && typeof alias === "string")
          problema.code = alias;
      } catch {
        /* empty body or not JSON: it is decided by the status alone */
      }
      // An invalid CSRF is flagged so it can be renewed (see `pedir`).
      if (respuesta.status === 403 && problema?.code === "csrf_invalid") throw new CsrfCaducado();
      throw traducirError(respuesta.status, problema, {
        retryAfter: respuesta.headers.get("Retry-After"),
        idPeticion: respuesta.headers.get("X-Request-Id"),
      });
    }
    return respuesta;
  }

  /** Reads the body and validates it with the schema. */
  private async leer<T>(p: Peticion<T>, respuesta: Response): Promise<T> {
    if (p.esquema === null) return undefined as T;
    let cuerpo: unknown;
    try {
      cuerpo = await respuesta.json();
    } catch {
      throw new ErrorFuente("respuesta_invalida");
    }
    const resultado = p.esquema.safeParse(cuerpo);
    // If the server answers with something that breaks the contract, it is NOT painted (nor guessed).
    if (!resultado.success) throw new ErrorFuente("respuesta_invalida");
    return resultado.data;
  }
}

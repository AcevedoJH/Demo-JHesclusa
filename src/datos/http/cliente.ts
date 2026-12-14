/**
 * Cliente HTTP de la API del panel (doc 15). Una sola pieza hace TODAS las llamadas, así las
 * reglas comunes viven en un único sitio:
 *  - la respuesta se valida con ZOD en la frontera (si no cumple el contrato → `respuesta_invalida`),
 *  - los errores del servidor (401/403/404/409/412/422/429/5xx y fallos de red) se traducen a
 *    `ErrorFuente` con un código estable (ver `errores.ts`),
 *  - cabeceras de seguridad y concurrencia: `X-CSRF-Token` en lo que modifica, `If-Match` con la
 *    versión que vio la persona, `Idempotency-Key` en lo que no debe repetirse,
 *  - la sesión viaja en una cookie `__Host-` (HttpOnly): la interfaz nunca ve ni guarda credenciales.
 * Nada de esto se usa con la fuente de ejemplo; es lo que se conecta cuando exista el backend.
 */
import type { ZodType } from "zod";
import { ErrorFuente } from "../errores";
import { traducirError, type ProblemaServidor } from "./errores";

export interface OpcionesCliente {
  /** Origen de la API (por defecto, el mismo sitio: ""). */
  baseUrl?: string;
  /** `fetch` inyectable (en las pruebas es un doble sin red). */
  fetch?: typeof fetch;
  /** Cómo conseguir el token CSRF. Por defecto, `GET /api/v1/csrf`. */
  obtenerCsrf?: () => Promise<string>;
  /** Se llama con cada error final (tras traducirlo): sirve para reaccionar a 401 y cuenta suspendida. */
  alErrorGlobal?: (err: ErrorFuente) => void;
}

export type MetodoHttp = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface Peticion<T> {
  metodo: MetodoHttp;
  /** Ruta con la barra inicial, p. ej. `/api/v1/servers`. */
  ruta: string;
  consulta?: Record<string, string | number | boolean | undefined>;
  /** Cuerpo JSON (solo en POST/PUT/PATCH/DELETE). */
  cuerpo?: unknown;
  /** Versión que vio la persona → cabecera `If-Match` (concurrencia optimista). */
  version?: number;
  /** Añade `Idempotency-Key` para que un reintento no repita la acción (aprobar, crear token…). */
  idempotente?: boolean;
  /**
   * Petición a OTRO servicio (el Worker de formularios): sin cookies, sin token CSRF y sin renovarlo. La protección de ese
   * servicio no es la sesión del panel (reCAPTCHA y límites por IP).
   */
  externa?: boolean;
  /** Esquema Zod de la respuesta; `null` = no se espera cuerpo (204 o se ignora). */
  esquema: ZodType<T> | null;
}

/** Señal interna: el token CSRF caducó (403 `csrf_invalid`). No sale del cliente: se renueva y se reintenta una vez. */
class CsrfCaducado extends Error {}

export class ClienteApi {
  private csrf: string | null = null;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly pedirCsrf: () => Promise<string>;
  private readonly alErrorGlobal?: (err: ErrorFuente) => void;

  constructor(opciones: OpcionesCliente = {}) {
    this.baseUrl = opciones.baseUrl ?? "";
    // `fetch` del navegador (se enlaza a globalThis para que no pierda su contexto).
    this.fetchFn = opciones.fetch ?? ((...args) => globalThis.fetch(...args));
    this.alErrorGlobal = opciones.alErrorGlobal;
    this.pedirCsrf = opciones.obtenerCsrf ?? (() => this.descargarCsrf());
  }

  /** Token CSRF por defecto: lo da el servidor y se guarda en memoria (nunca en el almacenamiento). */
  private async descargarCsrf(): Promise<string> {
    const r = await this.enviar({ metodo: "GET", ruta: "/api/v1/csrf", esquema: null }, null);
    const cuerpo = (await r.json()) as { token?: unknown };
    if (typeof cuerpo.token !== "string" || cuerpo.token === "") {
      throw new ErrorFuente("respuesta_invalida");
    }
    return cuerpo.token;
  }

  /** Hace la petición y devuelve el cuerpo ya validado (o `undefined` si no se esperaba). */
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
        // Un CSRF caducado se renueva UNA vez; cualquier otro error sube tal cual.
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

  /** ¿Responde el servidor a una ruta normal (sin Access)? Cualquier respuesta HTTP vale: lo que importa es que haya red. */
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

  /** Envía la petición; si el servidor responde con error, lo traduce y lo lanza. */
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
        // La cookie de sesión viaja sola (mismo origen); la interfaz nunca la toca.
        credentials: p.externa ? "omit" : "same-origin",
        ...(p.cuerpo !== undefined ? { body: JSON.stringify(p.cuerpo) } : {}),
      });
    } catch {
      // Sin conexión, DNS, CORS, servidor caído…: no hay respuesta que interpretar.
      // Salvedad: las rutas de administración están detrás de Cloudflare Access. Si la sesión de Access ha caducado,
      // Cloudflare redirige a su login (otro dominio) y el navegador lo corta como «fallo de red». Se distingue
      // preguntando a una ruta normal: si esa SÍ responde, hay red y lo que falta es renovar el acceso.
      if (!p.externa && url.pathname.startsWith("/api/v1/admin/") && (await this.hayRed()))
        throw new ErrorFuente("acceso_caducado");
      throw new ErrorFuente("red");
    }

    if (!respuesta.ok) {
      let problema: ProblemaServidor | null = null;
      try {
        problema = (await respuesta.json()) as ProblemaServidor;
        // El Worker de formularios llama `error` a lo que el panel llama `code` (ver doc 43 §2).
        const alias = (problema as { error?: unknown } | null)?.error;
        if (problema && problema.code === undefined && typeof alias === "string")
          problema.code = alias;
      } catch {
        /* cuerpo vacío o que no es JSON: se decide solo por el estado */
      }
      // Un CSRF inválido se marca para poder renovarlo (ver `pedir`).
      if (respuesta.status === 403 && problema?.code === "csrf_invalid") throw new CsrfCaducado();
      throw traducirError(respuesta.status, problema, {
        retryAfter: respuesta.headers.get("Retry-After"),
        idPeticion: respuesta.headers.get("X-Request-Id"),
      });
    }
    return respuesta;
  }

  /** Lee el cuerpo y lo valida con el esquema. */
  private async leer<T>(p: Peticion<T>, respuesta: Response): Promise<T> {
    if (p.esquema === null) return undefined as T;
    let cuerpo: unknown;
    try {
      cuerpo = await respuesta.json();
    } catch {
      throw new ErrorFuente("respuesta_invalida");
    }
    const resultado = p.esquema.safeParse(cuerpo);
    // Si el servidor responde con algo que no cumple el contrato, NO se pinta (ni se adivina).
    if (!resultado.success) throw new ErrorFuente("respuesta_invalida");
    return resultado.data;
  }
}

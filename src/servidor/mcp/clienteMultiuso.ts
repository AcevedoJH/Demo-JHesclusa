/**
 * Client of the administration API of the MULTIPURPOSE MCP (port :3001). It is the ONLY place in the
 * panel that talks to that service. It coexists with `ClienteCola` (which speaks the approval-queue contract with the
 * Instagram MCP and is left untouched).
 *
 * Rules (same as `ClienteCola`, plus this contract's own):
 *  - The master secret NEVER travels: each request carries the token DERIVED for its scope (`tokenDerivado.ts`).
 *  - Per server (profile): `X-Profile-Id` header and the token derived for that profile. Registration and status use the
 *    service one. An id with an invalid shape is rejected here, before leaving.
 *  - `Accept-Language` is forwarded so the catalogue's texts arrive in the person's language.
 *  - Everything that arrives is VALIDATED with Zod before passing it to the browser. Secrets are never returned: the MCP
 *    only says "stored" (`stored`), and the client accepts nothing else either.
 *  - Errors are translated into the panel's codes. A network failure, a wrongly set token or a strange response are
 *    `502 upstream_error` WITHOUT details. A 429 is "wait N s", NEVER "invalid token".
 */
import { registrarError } from "../registro";
import { z } from "zod";
import { ErrorHttp, errorDelServidorDeOrigen, noEncontrado, validacion } from "../http/errores";
import { EsquemaListaTrabajos, EsquemaTrabajoMultiuso } from "./trabajosMultiuso";
import { AMBITO_SERVICIO, FORMATO_PERFIL_MCP, derivarTokenAdmin } from "./tokenDerivado";

export interface DestinoMultiuso {
  /** Internal address of the administration door, e.g. `http://multipurpose-mcp:3001` (no trailing slash). */
  urlBase: string;
  /** Master secret (the MCP's `ADMIN_TOKEN`), decrypted an instant before use. It is never sent as-is. */
  secretoMaestro: string;
}

export type Idioma = "es" | "en";

const ESPERA_MS = 10_000;
const FORMATO_MODULO = /^[a-z][a-z0-9_]{1,30}$/;

/* ------------------------------- Schemas ------------------------------- */

const EsquemaCampo = z.object({
  name: z.string(),
  type: z.string(),
  secret: z.boolean(),
  required: z.boolean(),
  max: z.number().int().nullable(),
  label: z.string(),
  allowed_host: z.string().nullable(),
  // Optional: an older MCP does not send them (then the field has no group nor help).
  group: z.object({ id: z.string(), label: z.string() }).nullable().optional(),
  action: z.object({ id: z.string(), label: z.string() }).nullable().optional(),
});
export type CampoModuloMcp = z.infer<typeof EsquemaCampo>;

const EsquemaModuloCatalogo = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  fields: z.array(EsquemaCampo),
  tools: z.array(z.object({ name: z.string(), description: z.string() })),
  buttons: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
});
export type ModuloCatalogo = z.infer<typeof EsquemaModuloCatalogo>;

/** An enabled module: the NON-secret configuration and, for each secret, only that it is stored. */
const EsquemaModuloActivo = z.object({
  id: z.string(),
  config: z.record(z.string(), z.unknown()),
  secrets: z.record(z.string(), z.object({ stored: z.literal(true) })),
});
export type ModuloActivoMcp = z.infer<typeof EsquemaModuloActivo>;

const EsquemaEstado = z.object({
  admin_token: z.object({
    rotated_at: z.string().nullable(),
    age_days: z.number().int().nullable(),
    max_age_days: z.number().int(),
    overdue: z.boolean().nullable(),
    next_configured: z.boolean(),
    next_stale: z.boolean(),
  }),
  in_flight: z.object({
    total: z.number().int(),
    instagram: z.number().int(),
    webhook: z.number().int(),
    email: z.number().int(),
  }),
});
export type EstadoMcp = z.infer<typeof EsquemaEstado>;

const EsquemaAlta = z.object({
  profile_id: z.string().regex(FORMATO_PERFIL_MCP),
  token: z.string().min(1),
});

/* ------------------------------- Errors -------------------------------- */

/** Translates a multipurpose MCP error response (`{ error: { code, params, message } }`) into a panel error. */
export async function traducirErrorMultiuso(r: Response): Promise<ErrorHttp> {
  let cuerpo: { error?: { code?: unknown; params?: Record<string, unknown> } } = {};
  try {
    cuerpo = (await r.json()) as typeof cuerpo;
  } catch {
    /* no JSON body: decided by the status alone */
  }
  const codigo = typeof cuerpo.error?.code === "string" ? cuerpo.error.code : "";
  const params = cuerpo.error?.params ?? {};
  switch (r.status) {
    case 404:
      return noEncontrado();
    case 409:
      // `not_editable`, `invalid_state`, `module_not_enabled`, `queue_full`: the person sees the stable reason.
      return new ErrorHttp(409, codigo === "not_editable" ? "not_editable" : "conflict");
    case 412: {
      const actual = Number(params["current"]);
      return new ErrorHttp(412, "version_conflict", {
        ...(Number.isInteger(actual) ? { currentVersion: actual } : {}),
      });
    }
    case 422: {
      // When approving, the MCP looks at the file again: if it is no longer valid, a specific error (as in the Instagram queue).
      if (codigo === "media_rejected") return new ErrorHttp(422, "media_not_accepted");
      // Invalid module configuration: it says WHICH field and why, never the value.
      const campo = typeof params["field"] === "string" ? params["field"] : "body";
      const problema = typeof params["problem"] === "string" ? params["problem"] : "invalid";
      return validacion([{ field: campo, code: problema }]);
    }
    case 400:
    case 413:
      return validacion([{ field: "body", code: "invalid" }]);
    case 429: {
      // Too many requests (or too many input failures): one must WAIT, it is not an invalid token.
      const espera = Number(r.headers.get("retry-after") ?? params["retry_after"]);
      return new ErrorHttp(429, "rate_limited", {
        retryAfter: Number.isFinite(espera) && espera > 0 ? espera : 5,
      });
    }
    default:
      // 401/403 (wrongly set token), 5xx…: something is wrong with the connection, not with the person.
      registrarError({
        mensaje: "mcp_multiuso_respuesta_inesperada",
        estado: r.status,
        codigo: codigo.slice(0, 40),
      });
      return errorDelServidorDeOrigen();
  }
}

/* ------------------------------- Client -------------------------------- */

export class ClienteMultiuso {
  constructor(
    private readonly destino: DestinoMultiuso,
    /** Injectable for tests. */
    private readonly peticionar: typeof fetch = fetch,
  ) {}

  private async enviar(
    metodo: string,
    ruta: string,
    opciones: {
      /** Scope of the token: the server's id, or `service`. */
      ambito: string;
      /** If the route is "of a server", its id also goes in `X-Profile-Id`. */
      perfil?: string;
      cuerpo?: unknown;
      idioma?: Idioma;
      espera?: number;
      /** Version the person is looking at (`If-Match`): if it already changed, the MCP answers 412. */
      version?: number;
      consulta?: Record<string, string | undefined>;
    },
  ): Promise<Response> {
    const cabeceras: Record<string, string> = {
      authorization: `Bearer ${derivarTokenAdmin(this.destino.secretoMaestro, opciones.ambito)}`,
    };
    if (opciones.perfil !== undefined) cabeceras["x-profile-id"] = opciones.perfil;
    if (opciones.idioma !== undefined) cabeceras["accept-language"] = opciones.idioma;
    if (opciones.cuerpo !== undefined) cabeceras["content-type"] = "application/json";
    if (opciones.version !== undefined) cabeceras["if-match"] = `"${opciones.version}"`;
    const url = new URL(`${this.destino.urlBase}${ruta}`);
    for (const [k, v] of Object.entries(opciones.consulta ?? {}))
      if (v !== undefined) url.searchParams.set(k, v);
    let r: Response;
    try {
      r = await this.peticionar(url, {
        method: metodo,
        headers: cabeceras,
        body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
        signal: AbortSignal.timeout(opciones.espera ?? ESPERA_MS),
      });
    } catch (e) {
      // No connection, timeout… Only the kind of failure: never the URL nor the token.
      registrarError({
        mensaje: "mcp_multiuso_sin_conexion",
        error: e instanceof Error ? e.name : "desconocido",
      });
      throw errorDelServidorDeOrigen();
    }
    if (!r.ok) throw await traducirErrorMultiuso(r);
    return r;
  }

  private async leer<T>(r: Response, esquema: z.ZodType<T>): Promise<T> {
    try {
      return esquema.parse(await r.json());
    } catch {
      registrarError({ mensaje: "mcp_multiuso_respuesta_invalida" });
      throw errorDelServidorDeOrigen();
    }
  }

  /** A server id with an invalid shape does not even leave: the MCP would give the same 404 as for a non-existent one. */
  private perfil(id: string): string {
    if (!FORMATO_PERFIL_MCP.test(id)) throw noEncontrado();
    return id;
  }

  private modulo(id: string): string {
    if (!FORMATO_MODULO.test(id)) throw noEncontrado();
    return id;
  }

  /* ---- Service (token of scope `service`) ---- */

  /** Service status: days of the administration token, half-done rotation and in-flight sends. No secrets. */
  async estado() {
    return this.leer(
      await this.enviar("GET", "/status", { ambito: AMBITO_SERVICIO }),
      EsquemaEstado,
    );
  }

  /**
   * Registers a server (profile). Returns its id and the AGENT's token, which only exists in this response: the
   * caller must store it encrypted for the gateway and not show it.
   */
  async crearPerfil() {
    const a = await this.leer(
      await this.enviar("POST", "/profiles", { ambito: AMBITO_SERVICIO }),
      EsquemaAlta,
    );
    return { profileId: a.profile_id, tokenAgente: a.token };
  }

  /* ---- Of a server (token derived from its id) ---- */

  /** Removes the server and deletes everything of its in the MCP. */
  async borrarPerfil(id: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("DELETE", `/profiles/${p}`, { ambito: p });
    await r.body?.cancel();
  }

  /**
   * Moderation pause: the MCP stops accepting the agent's token and moving its queues (nothing is deleted). Idempotent.
   */
  async pausarPerfil(id: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/profiles/${p}/pause`, { ambito: p });
    await r.body?.cancel();
  }

  /** Lifts the pause. Idempotent. */
  async reanudarPerfil(id: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/profiles/${p}/resume`, { ambito: p });
    await r.body?.cancel();
  }

  /** Issues a new agent token (the previous one stops being valid). */
  async rotarTokenAgente(id: string) {
    const p = this.perfil(id);
    const a = await this.leer(
      await this.enviar("POST", `/profiles/${p}/rotate-token`, { ambito: p }),
      EsquemaAlta,
    );
    return { profileId: a.profile_id, tokenAgente: a.token };
  }

  /** Catalogue of modules with their fields, in the person's language and with what they already have enabled. */
  async catalogo(id: string, idioma: Idioma) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", "/modules", { ambito: p, perfil: p, idioma });
    return (await this.leer(r, z.object({ modules: z.array(EsquemaModuloCatalogo) }))).modules;
  }

  /** What the server has enabled. Secrets only appear as "stored". */
  async modulosActivos(id: string) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", "/profile/modules", { ambito: p, perfil: p });
    return (await this.leer(r, z.object({ modules: z.array(EsquemaModuloActivo) }))).modules;
  }

  /**
   * Enables or updates a module. `campos` = `{ field: value }`. A secret that is not sent is KEPT (the MCP
   * allows it if it was already stored); one that is sent replaces it.
   */
  async guardarModulo(
    id: string,
    modulo: string,
    campos: Record<string, unknown>,
    idioma?: Idioma,
  ) {
    const p = this.perfil(id);
    const m = this.modulo(modulo);
    const r = await this.enviar("PUT", `/profile/modules/${m}`, {
      ambito: p,
      perfil: p,
      cuerpo: { fields: campos },
      ...(idioma === undefined ? {} : { idioma }),
    });
    return this.leer(r, EsquemaModuloActivo);
  }

  /**
   * Configuration help for a module (e.g. "detect my Telegram chat"): the MCP runs the action with what is typed
   * in the form and returns a result. It stores nothing. Validation errors arrive as `validacion`.
   */
  async ejecutarAccion(
    id: string,
    modulo: string,
    accion: string,
    campos: Record<string, unknown>,
    idioma?: Idioma,
  ) {
    const p = this.perfil(id);
    const m = this.modulo(modulo);
    if (!FORMATO_MODULO.test(accion)) throw new ErrorHttp(404, "not_found");
    const r = await this.enviar("POST", `/profile/modules/${m}/actions/${accion}`, {
      ambito: p,
      perfil: p,
      cuerpo: { fields: campos },
      ...(idioma === undefined ? {} : { idioma }),
    });
    return (await this.leer(r, z.object({ result: z.record(z.string(), z.string()) }))).result;
  }

  /* ---- Proposal queue (modules with approval): Instagram, webhook and email ---- */

  /** The proposals of all the server's modules (or of one), most recent first. */
  async trabajos(
    id: string,
    filtro: { estado?: string; modulo?: string; limite?: number },
    idioma: Idioma,
  ) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", "/jobs", {
      ambito: p,
      perfil: p,
      idioma,
      consulta: {
        status: filtro.estado,
        module: filtro.modulo,
        limit: filtro.limite === undefined ? undefined : String(filtro.limite),
      },
    });
    return this.leer(r, EsquemaListaTrabajos);
  }

  async trabajo(id: string, job: string, idioma: Idioma) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", `/jobs/${encodeURIComponent(job)}`, {
      ambito: p,
      perfil: p,
      idioma,
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  /** Instagram only and only while awaiting approval (a webhook or an email is not edited: 409 `not_editable`). */
  async editarTrabajo(
    id: string,
    job: string,
    version: number,
    actor: string,
    cambios: { caption?: string; alt_text?: string; publish_at?: string },
    idioma: Idioma,
  ) {
    const p = this.perfil(id);
    const r = await this.enviar("PATCH", `/jobs/${encodeURIComponent(job)}`, {
      ambito: p,
      perfil: p,
      idioma,
      version,
      cuerpo: { actor, ...cambios },
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  async aprobarTrabajo(id: string, job: string, version: number, actor: string, idioma: Idioma) {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(job)}/approve`, {
      ambito: p,
      perfil: p,
      idioma,
      version,
      cuerpo: { actor },
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  async rechazarTrabajo(
    id: string,
    job: string,
    version: number,
    actor: string,
    motivo: string,
    idioma: Idioma,
  ) {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(job)}/reject`, {
      ambito: p,
      perfil: p,
      idioma,
      version,
      cuerpo: { actor, reason: motivo },
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  /** Disables the module and deletes its credentials in the MCP. */
  async quitarModulo(id: string, modulo: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("DELETE", `/profile/modules/${this.modulo(modulo)}`, {
      ambito: p,
      perfil: p,
    });
    await r.body?.cancel();
  }
}

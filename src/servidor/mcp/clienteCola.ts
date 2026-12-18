/**
 * Client of the administration API of an MCP server with an approval queue
 * (`GET/PATCH/POST … /admin/jobs…`). It is the ONLY place in the panel that talks to that server.
 *
 * Rules:
 *  - Always with `Authorization: Bearer <ADMIN_TOKEN>` (the server's token, decrypted just before use).
 *  - Actions that change something carry the `actor` (who, from the panel) and `If-Match` with the version.
 *  - Everything that arrives is VALIDATED with Zod before passing it to the browser (no forwarding JSON unseen).
 *  - The server's errors are translated into the panel's codes. A network failure, a wrongly
 *    set token or a strange response become `502 upstream_error` WITHOUT details
 *    (the origin server's text never reaches the person).
 */
import { registrarError } from "../registro";
import { z } from "zod";
import { ErrorHttp, errorDelServidorDeOrigen, noEncontrado, validacion } from "../http/errores";

const ESTADOS = [
  "pending_approval",
  "rejected",
  "pending",
  "processing",
  "published",
  "failed",
] as const;
const Estado = z.enum(ESTADOS);

/** A job (publication) as exposed by the MCP's administration API (`jobToApi`). */
export const EsquemaJobMcp = z.object({
  id: z.string(),
  status: Estado,
  version: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
  publish_at: z.string(),
  created_by: z.string(),
  request: z.object({
    media_type: z.enum(["IMAGE", "REELS", "STORIES"]),
    media_url: z.string(),
    caption: z.string().optional(),
    alt_text: z.string().optional(),
    share_to_feed: z.boolean().optional(),
  }),
  /** Result of inspecting the file; absent on old jobs. */
  media_check: z
    .object({
      ok: z.boolean(),
      problems: z.array(z.object({ code: z.string(), message: z.string() })).default([]),
      warnings: z.array(z.object({ code: z.string(), message: z.string() })).default([]),
      info: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
      unverified: z.array(z.string()).default([]),
      checked_at: z.string(),
    })
    .optional(),
  approved_by: z.string().optional(),
  approved_at: z.string().optional(),
  rejected_by: z.string().optional(),
  rejected_at: z.string().optional(),
  rejection_reason: z.string().optional(),
  trashed_at: z.string().optional(),
  trashed_by: z.string().optional(),
  trashed_from_status: Estado.optional(),
  edits: z
    .array(
      z.object({
        at: z.string(),
        by: z.string(),
        // The contract says snake_case, but MCP v1.7.0 and earlier send `altText` and `publishAt` as they
        // store them internally. Both forms are accepted and normalised: otherwise ONE single edit of the date
        // made validation fail for the WHOLE list and the whole inbox stayed on "the server could not respond".
        field: z.preprocess(
          (v) => (v === "altText" ? "alt_text" : v === "publishAt" ? "publish_at" : v),
          z.enum(["caption", "alt_text", "publish_at"]),
        ),
        from: z.string().nullable(),
        to: z.string().nullable(),
      }),
    )
    .default([]),
  error: z.string().optional(),
});
export type JobMcp = z.infer<typeof EsquemaJobMcp>;

const EsquemaLista = z.object({ jobs: z.array(EsquemaJobMcp), next_cursor: z.string().nullable() });
const EsquemaEstadisticas = z.object({
  counts: z.record(z.string(), z.number()),
  total: z.number(),
  trashed: z.number(),
  next_publish_at: z.string().nullable(),
});
const EsquemaManifiesto = z.object({
  name: z.string(),
  version: z.string(),
  contract_version: z.string(),
  capabilities: z.array(z.string()),
});

export interface DestinoCola {
  /** Internal address, e.g. `http://mcp-instagram:3001` (no trailing slash). */
  urlBase: string;
  /** `ADMIN_TOKEN` in the clear (decrypted an instant before the request). */
  token: string;
}

export interface CambiosPublicacion {
  caption?: string;
  alt_text?: string;
  publish_at?: string;
}

export interface FiltroLista {
  estado?: string;
  limite?: number;
  cursor?: string;
  papelera?: boolean;
}

/** Maximum time to wait for the server to answer (prevents hanging the panel if the MCP does not respond). */
const ESPERA_MS = 10_000;

/** Translates an MCP error response into a panel error. */
export async function traducirErrorMcp(r: Response): Promise<ErrorHttp> {
  let cuerpo: Record<string, unknown> = {};
  try {
    cuerpo = (await r.json()) as Record<string, unknown>;
  } catch {
    /* no JSON body: decided by the status alone */
  }
  switch (r.status) {
    case 404:
      return noEncontrado();
    case 409:
      return new ErrorHttp(409, "conflict");
    case 412:
      return new ErrorHttp(412, "version_conflict", {
        ...(typeof cuerpo.current_version === "number"
          ? { currentVersion: cuerpo.current_version }
          : {}),
      });
    case 422: {
      if (cuerpo.code === "publish_at_too_soon") return new ErrorHttp(422, "publish_at_too_soon");
      const issues = Array.isArray(cuerpo.issues)
        ? (cuerpo.issues as { path?: unknown; code?: unknown }[])
        : [];
      // When approving, the MCP looks at the file again: if it no longer complies, a specific error is reported.
      if (issues.some((i) => typeof i.code === "string" && /^(media|url)_/.test(i.code)))
        return new ErrorHttp(422, "media_not_accepted");
      return validacion(issues.map((i) => ({ field: String(i.path ?? "body"), code: "invalid" })));
    }
    case 400:
    case 413:
      // The panel already validates what it sends: if the MCP rejects it on shape, it is reported as validation.
      return validacion([{ field: "body", code: "invalid" }]);
    case 429: {
      const espera = Number(r.headers.get("retry-after"));
      return new ErrorHttp(429, "rate_limited", {
        retryAfter: Number.isFinite(espera) && espera > 0 ? espera : 5,
      });
    }
    default:
      // 401/403 (wrongly set token), 5xx, 503 for sessions…: something is wrong with the connection, not with the person.
      registrarError({ mensaje: "mcp_respuesta_inesperada", estado: r.status });
      return errorDelServidorDeOrigen();
  }
}

export class ClienteCola {
  constructor(
    private readonly destino: DestinoCola,
    /** Injectable for tests. */
    private readonly peticionar: typeof fetch = fetch,
  ) {}

  private async enviar(
    metodo: string,
    ruta: string,
    opciones: {
      cuerpo?: unknown;
      version?: number;
      consulta?: Record<string, string | undefined>;
      señal?: AbortSignal;
    } = {},
  ): Promise<Response> {
    const url = new URL(`${this.destino.urlBase}/admin${ruta}`);
    for (const [k, v] of Object.entries(opciones.consulta ?? {}))
      if (v !== undefined) url.searchParams.set(k, v);
    const cabeceras: Record<string, string> = { authorization: `Bearer ${this.destino.token}` };
    if (opciones.cuerpo !== undefined) cabeceras["content-type"] = "application/json";
    if (opciones.version !== undefined) cabeceras["if-match"] = String(opciones.version);
    let r: Response;
    try {
      r = await this.peticionar(url, {
        method: metodo,
        headers: cabeceras,
        body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
        signal: opciones.señal ?? AbortSignal.timeout(ESPERA_MS),
      });
    } catch (e) {
      // No connection, timeout… Only the kind of failure is logged, never the URL nor the token.
      registrarError({
        mensaje: "mcp_sin_conexion",
        error: e instanceof Error ? e.name : "desconocido",
      });
      throw errorDelServidorDeOrigen();
    }
    if (!r.ok) throw await traducirErrorMcp(r);
    return r;
  }

  /** Reads and validates the JSON body of a successful response. */
  private async leer<T>(r: Response, esquema: z.ZodType<T>): Promise<T> {
    try {
      return esquema.parse(await r.json());
    } catch {
      registrarError({ mensaje: "mcp_respuesta_invalida" });
      throw errorDelServidorDeOrigen();
    }
  }

  /** Server and contract data. Also used as "is it responding?", which is why it waits little. */
  async manifiesto(esperaMs = 3000) {
    return this.leer(
      await this.enviar("GET", "/manifest", { señal: AbortSignal.timeout(esperaMs) }),
      EsquemaManifiesto,
    );
  }

  async estadisticas() {
    return this.leer(await this.enviar("GET", "/stats"), EsquemaEstadisticas);
  }

  async listar(f: FiltroLista) {
    const r = await this.enviar("GET", "/jobs", {
      consulta: {
        status: f.estado,
        limit: f.limite === undefined ? undefined : String(f.limite),
        cursor: f.cursor,
        trashed: f.papelera ? "true" : undefined,
      },
    });
    return this.leer(r, EsquemaLista);
  }

  async obtener(id: string) {
    return this.leer(await this.enviar("GET", `/jobs/${encodeURIComponent(id)}`), EsquemaJobMcp);
  }

  async editar(id: string, version: number, actor: string, cambios: CambiosPublicacion) {
    const r = await this.enviar("PATCH", `/jobs/${encodeURIComponent(id)}`, {
      version,
      cuerpo: { actor, ...cambios },
    });
    return this.leer(r, EsquemaJobMcp);
  }

  async aprobar(id: string, version: number, actor: string, publicarYa: boolean) {
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(id)}/approve`, {
      version,
      cuerpo: { actor, ...(publicarYa ? { publish_now: true } : {}) },
    });
    return this.leer(r, EsquemaJobMcp);
  }

  async rechazar(id: string, version: number, actor: string, motivo: string) {
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(id)}/reject`, {
      version,
      cuerpo: { actor, reason: motivo },
    });
    return this.leer(r, EsquemaJobMcp);
  }

  /** `unapprove`, `reopen`, `retry`, `trash` or `restore`: they only carry the version and the actor. */
  async transicion(
    id: string,
    accion: "unapprove" | "reopen" | "retry" | "trash" | "restore",
    version: number,
    actor: string,
  ) {
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(id)}/${accion}`, {
      version,
      cuerpo: { actor },
    });
    return this.leer(r, EsquemaJobMcp);
  }

  /** Deletes forever (only from the trash). */
  async eliminar(id: string, version: number, actor: string): Promise<void> {
    const r = await this.enviar("DELETE", `/jobs/${encodeURIComponent(id)}`, {
      version,
      cuerpo: { actor },
    });
    await r.body?.cancel();
  }

  async vaciarPapelera(actor: string): Promise<number> {
    const r = await this.enviar("POST", "/trash/empty", { cuerpo: { actor } });
    return (await this.leer(r, z.object({ deleted: z.number().int() }))).deleted;
  }

  /** Opens the event channel (SSE). The caller reads `respuesta.body` and cancels with the signal. */
  async abrirEventos(señal: AbortSignal): Promise<Response> {
    return this.enviar("GET", "/events", { señal });
  }
}

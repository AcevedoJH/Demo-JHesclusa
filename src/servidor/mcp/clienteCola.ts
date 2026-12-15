/**
 * Cliente de la API de administración de un servidor MCP con cola de aprobación (contrato del doc 05,
 * `GET/PATCH/POST … /admin/jobs…`). Es el ÚNICO sitio del panel que habla con ese servidor.
 *
 * Reglas:
 *  - Siempre con `Authorization: Bearer <ADMIN_TOKEN>` (el token del servidor, descifrado justo antes de usarlo).
 *  - Las acciones que cambian algo llevan el `actor` (quién, desde el panel) y `If-Match` con la versión.
 *  - Todo lo que llega se VALIDA con Zod antes de pasarlo al navegador (nada de reenviar JSON sin mirar).
 *  - Los errores del servidor se traducen a los códigos del panel (doc 30 §4). Un fallo de red, un
 *    token mal puesto o una respuesta rara se convierten en `502 upstream_error` SIN detalles
 *    (el texto del servidor de origen nunca llega a la persona).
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

/** Un trabajo (publicación) tal como lo expone la API de administración del MCP (`jobToApi`). */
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
  /** Resultado de inspeccionar el archivo (MCP-10, v1.6.0); ausente en trabajos antiguos. */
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
        // El contrato (doc 05) dice snake_case, pero el MCP v1.7.0 y anteriores envían `altText` y `publishAt` tal como
        // los guarda por dentro. Se aceptan las dos formas y se normalizan: si no, UNA sola edición de la fecha
        // hacía fallar la validación de TODA la lista y la bandeja entera se quedaba en «el servidor no ha podido responder».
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
  /** Dirección interna, p. ej. `http://mcp-instagram:3001` (sin barra final). */
  urlBase: string;
  /** `ADMIN_TOKEN` en claro (descifrado un instante antes de la petición). */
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

/** Tiempo máximo de espera a que el servidor conteste (evita colgar el panel si el MCP no responde). */
const ESPERA_MS = 10_000;

/** Traduce una respuesta de error del MCP a un error del panel. */
export async function traducirErrorMcp(r: Response): Promise<ErrorHttp> {
  let cuerpo: Record<string, unknown> = {};
  try {
    cuerpo = (await r.json()) as Record<string, unknown>;
  } catch {
    /* sin cuerpo JSON: se decide solo por el estado */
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
      // Al aprobar, el MCP vuelve a mirar el archivo: si ya no cumple, se informa con un error propio.
      if (issues.some((i) => typeof i.code === "string" && /^(media|url)_/.test(i.code)))
        return new ErrorHttp(422, "media_not_accepted");
      return validacion(issues.map((i) => ({ field: String(i.path ?? "body"), code: "invalid" })));
    }
    case 400:
    case 413:
      // El panel ya valida lo que envía: si el MCP lo rechaza por forma, se informa como validación.
      return validacion([{ field: "body", code: "invalid" }]);
    case 429: {
      const espera = Number(r.headers.get("retry-after"));
      return new ErrorHttp(429, "rate_limited", {
        retryAfter: Number.isFinite(espera) && espera > 0 ? espera : 5,
      });
    }
    default:
      // 401/403 (token mal puesto), 5xx, 503 de sesiones…: algo falla en la conexión, no en la persona.
      registrarError({ mensaje: "mcp_respuesta_inesperada", estado: r.status });
      return errorDelServidorDeOrigen();
  }
}

export class ClienteCola {
  constructor(
    private readonly destino: DestinoCola,
    /** Inyectable para las pruebas. */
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
      // Sin conexión, tiempo agotado… Se registra solo el tipo de fallo, nunca la URL ni el token.
      registrarError({
        mensaje: "mcp_sin_conexion",
        error: e instanceof Error ? e.name : "desconocido",
      });
      throw errorDelServidorDeOrigen();
    }
    if (!r.ok) throw await traducirErrorMcp(r);
    return r;
  }

  /** Lee y valida el cuerpo JSON de una respuesta correcta. */
  private async leer<T>(r: Response, esquema: z.ZodType<T>): Promise<T> {
    try {
      return esquema.parse(await r.json());
    } catch {
      registrarError({ mensaje: "mcp_respuesta_invalida" });
      throw errorDelServidorDeOrigen();
    }
  }

  /** Datos del servidor y del contrato. Se usa también como «¿responde?», por eso espera poco. */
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

  /** `unapprove`, `reopen`, `retry`, `trash` o `restore`: solo llevan la versión y el actor. */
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

  /** Elimina para siempre (solo desde la papelera). */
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

  /** Abre el canal de eventos (SSE). El llamador lee `respuesta.body` y cancela con la señal. */
  async abrirEventos(señal: AbortSignal): Promise<Response> {
    return this.enviar("GET", "/events", { señal });
  }
}

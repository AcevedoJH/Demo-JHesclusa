/**
 * A FAKE MCP server for tests: a real HTTP server (on a free port) that fulfils the
 * administration API contract with the same responses and errors as the real MCP
 * (v1.3.0: `{ jobs, next_cursor }`, `{ error: "precondition_failed", current_version }`, SSE…).
 * This way `fetch`, headers and the event stream are really tested, without Instagram or Docker.
 */
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export const TOKEN_ADMIN_PRUEBA = "t".repeat(40);
/** `MCP_AUTH_TOKEN` of the fake server (that of its MCP endpoint, DIFFERENT from the administration one). */
export const TOKEN_MCP_PRUEBA = "m".repeat(40);

type Estado = "pending_approval" | "rejected" | "pending" | "processing" | "published" | "failed";

export interface JobFalso {
  id: string;
  status: Estado;
  version: number;
  created_at: string;
  updated_at: string;
  publish_at: string;
  created_by: string;
  request: {
    media_type: "IMAGE" | "REELS" | "STORIES";
    media_url: string;
    caption?: string;
    alt_text?: string;
  };
  media_check?: {
    ok: boolean;
    problems: { code: string; message: string }[];
    warnings: { code: string; message: string }[];
    info: Record<string, string | number | boolean>;
    unverified: string[];
    checked_at: string;
  };
  approved_by?: string;
  rejected_by?: string;
  rejection_reason?: string;
  trashed_at?: string;
  trashed_from_status?: Estado;
  edits: {
    at: string;
    by: string;
    field: "caption" | "alt_text" | "publish_at";
    from: string | null;
    to: string | null;
  }[];
  error?: string;
}

export interface Peticion {
  metodo: string;
  ruta: string;
  autorizacion: string | undefined;
  ifMatch: string | undefined;
  cuerpo: Record<string, unknown> | null;
}

export class McpFalso {
  jobs: JobFalso[] = [];
  peticiones: Peticion[] = [];
  /** If set, ALL responses (except SSE) return this status (to simulate MCP failures). */
  forzarEstado: number | null = null;
  /** If set, "approve" answers 422 like the real MCP when the file no longer complies. */
  rechazarMedioAlAprobar = false;
  /** Capabilities the server claims in its manifest (to test a server that is not a queue one). */
  capacidades: string[] = ["approval-queue"];
  private servidor!: Server;
  private sse = new Set<ServerResponse>();
  puerto = 0;

  constructor(
    public token = TOKEN_ADMIN_PRUEBA,
    public tokenMcp = TOKEN_MCP_PRUEBA,
  ) {}

  get url(): string {
    return `http://127.0.0.1:${this.puerto}`;
  }

  async iniciar(): Promise<void> {
    this.servidor = createServer((req, res) => void this.atender(req, res));
    await new Promise<void>((ok) => this.servidor.listen(0, "127.0.0.1", ok));
    this.puerto = (this.servidor.address() as AddressInfo).port;
  }

  async cerrar(): Promise<void> {
    for (const r of this.sse) r.end();
    this.servidor.closeAllConnections();
    await new Promise<void>((ok) => this.servidor.close(() => ok()));
  }

  /** Adds a sample publication and returns it. */
  anadir(cambios: Partial<JobFalso> = {}): JobFalso {
    const ahora = new Date(Date.now() - this.jobs.length * 1000).toISOString();
    const job: JobFalso = {
      id: randomUUID(),
      status: "pending_approval",
      version: 1,
      created_at: ahora,
      updated_at: ahora,
      publish_at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      created_by: "agent",
      request: {
        media_type: "IMAGE",
        media_url: "https://cdn.ejemplo.org/a.jpg",
        caption: "Pie de ejemplo",
        alt_text: "Texto alt",
      },
      edits: [],
      ...cambios,
    };
    this.jobs.push(job);
    return job;
  }

  conexionesSse(): number {
    return this.sse.size;
  }

  /** Emits an SSE event to all connected panels. */
  emitir(nombre: string, job: JobFalso, estadoAnterior?: Estado): void {
    const carga = { job, ...(estadoAnterior ? { previous_status: estadoAnterior } : {}) };
    for (const r of this.sse) r.write(`event: ${nombre}\ndata: ${JSON.stringify(carga)}\n\n`);
  }

  private responder(
    res: ServerResponse,
    estado: number,
    cuerpo: unknown,
    cabeceras: Record<string, string> = {},
  ): void {
    res.writeHead(estado, { "content-type": "application/json", ...cabeceras });
    res.end(JSON.stringify(cuerpo));
  }

  private conEtag(res: ServerResponse, job: JobFalso): void {
    this.responder(res, 200, job, { etag: `"${job.version}"` });
  }

  private async leerCuerpo(req: IncomingMessage): Promise<Record<string, unknown> | null> {
    const trozos: Buffer[] = [];
    for await (const t of req) trozos.push(t as Buffer);
    const texto = Buffer.concat(trozos).toString("utf8");
    return texto ? (JSON.parse(texto) as Record<string, unknown>) : null;
  }

  private async atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://interno");
    const ruta = url.pathname;
    const metodo = req.method ?? "GET";
    const autorizacion = req.headers.authorization;
    const cuerpo = metodo === "GET" ? null : await this.leerCuerpo(req);
    this.peticiones.push({
      metodo,
      ruta,
      autorizacion,
      ifMatch: req.headers["if-match"] as string | undefined,
      cuerpo,
    });

    // Agents' MCP endpoint (the minimum for the registration checks): `/healthz` is public and
    // `/sse` requires the MCP_AUTH_TOKEN and opens an event channel that stays open, like the real MCP.
    if (metodo === "GET" && ruta === "/healthz") return this.responder(res, 200, { ok: true });
    if (metodo === "GET" && ruta === "/sse") {
      if (autorizacion !== `Bearer ${this.tokenMcp}`) {
        return this.responder(res, autorizacion === undefined ? 401 : 403, {
          error: "unauthorized",
        });
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write("event: endpoint\ndata: /messages?sessionId=falso\n\n");
      this.sse.add(res);
      res.on("close", () => this.sse.delete(res));
      return;
    }

    if (autorizacion === undefined) return this.responder(res, 401, { error: "unauthorized" });
    if (autorizacion !== `Bearer ${this.token}`)
      return this.responder(res, 403, { error: "forbidden" });
    if (this.forzarEstado && ruta !== "/admin/events") {
      return this.responder(res, this.forzarEstado, {
        error: "internal_error",
        detalle: "secreto-interno-que-no-debe-salir",
      });
    }

    if (metodo === "GET" && ruta === "/admin/manifest") {
      return this.responder(res, 200, {
        name: "mcp-falso",
        version: "1.3.0",
        contract_version: "1",
        capabilities: this.capacidades,
      });
    }
    if (metodo === "GET" && ruta === "/admin/stats") {
      const activos = this.jobs.filter((j) => !j.trashed_at);
      const conteo = (s: Estado) => activos.filter((j) => j.status === s).length;
      return this.responder(res, 200, {
        counts: {
          pending_approval: conteo("pending_approval"),
          rejected: conteo("rejected"),
          pending: conteo("pending"),
          processing: 0,
          published: conteo("published"),
          failed: 0,
        },
        total: activos.length,
        trashed: this.jobs.length - activos.length,
        next_publish_at: null,
      });
    }
    if (metodo === "GET" && ruta === "/admin/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      res.write(": conectado\n\n");
      this.sse.add(res);
      req.on("close", () => this.sse.delete(res));
      return;
    }
    if (metodo === "GET" && ruta === "/admin/jobs") {
      const estado = url.searchParams.get("status");
      const papelera = url.searchParams.get("trashed") === "true";
      const limite = Number(url.searchParams.get("limit") ?? 50);
      const inicio = Number(url.searchParams.get("cursor") ?? 0);
      const todos = this.jobs
        .filter((j) => (papelera ? !!j.trashed_at : !j.trashed_at))
        .filter((j) => !estado || j.status === estado)
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      const pagina = todos.slice(inicio, inicio + limite);
      const siguiente = inicio + limite < todos.length ? String(inicio + limite) : null;
      return this.responder(res, 200, { jobs: pagina, next_cursor: siguiente });
    }
    if (metodo === "POST" && ruta === "/admin/trash/empty") {
      const antes = this.jobs.length;
      this.jobs = this.jobs.filter((j) => !j.trashed_at);
      return this.responder(res, 200, { deleted: antes - this.jobs.length });
    }

    const m =
      /^\/admin\/jobs\/([^/]+)(?:\/(approve|reject|reopen|retry|unapprove|trash|restore))?$/.exec(
        ruta,
      );
    if (!m) return this.responder(res, 404, { error: "not_found" });
    const job = this.jobs.find((j) => j.id === m[1]);
    if (!job) return this.responder(res, 404, { error: "not_found" });
    const accion = m[2];
    if (metodo === "GET" && !accion) return this.conEtag(res, job);

    // From here on, everything requires If-Match and the actor.
    const ifMatch = String(req.headers["if-match"] ?? "")
      .replace(/^W\//, "")
      .replace(/"/g, "");
    if (!ifMatch)
      return this.responder(res, 400, { error: "bad_request", code: "if_match_required" });
    if (Number(ifMatch) !== job.version) {
      return this.responder(res, 412, {
        error: "precondition_failed",
        current_version: job.version,
      });
    }
    const actor = typeof cuerpo?.actor === "string" ? cuerpo.actor : "";
    if (!actor)
      return this.responder(res, 422, {
        error: "validation_error",
        issues: [{ path: "actor", message: "actor es obligatorio" }],
      });
    const sube = (estado?: Estado) => {
      if (estado) job.status = estado;
      job.version += 1;
      job.updated_at = new Date().toISOString();
    };

    if (metodo === "PATCH" && !accion) {
      if (job.status !== "pending_approval")
        return this.responder(res, 409, { error: "conflict", status: job.status });
      const caption = cuerpo?.caption;
      if (typeof caption === "string" && caption.length > 2200) {
        return this.responder(res, 422, {
          error: "validation_error",
          issues: [{ path: "caption", message: "Máximo 2200 caracteres" }],
        });
      }
      for (const campo of ["caption", "alt_text"] as const) {
        if (typeof cuerpo?.[campo] === "string") {
          job.edits.push({
            at: new Date().toISOString(),
            by: actor,
            field: campo,
            from: job.request[campo] ?? null,
            to: cuerpo[campo] as string,
          });
          job.request[campo] = cuerpo[campo] as string;
        }
      }
      if (typeof cuerpo?.publish_at === "string") {
        job.edits.push({
          at: new Date().toISOString(),
          by: actor,
          field: "publish_at",
          from: job.publish_at,
          to: cuerpo.publish_at,
        });
        job.publish_at = cuerpo.publish_at;
      }
      sube();
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "approve") {
      if (job.status !== "pending_approval")
        return this.responder(res, 409, { error: "conflict", status: job.status });
      if (this.rechazarMedioAlAprobar) {
        return this.responder(res, 422, {
          error: "validation_error",
          issues: [
            { path: "media_url", code: "media_not_jpeg", message: "No es un JPEG de verdad." },
          ],
        });
      }
      if (cuerpo?.publish_now !== true && Date.parse(job.publish_at) < Date.now() + 120_000) {
        return this.responder(res, 422, { error: "unprocessable", code: "publish_at_too_soon" });
      }
      job.approved_by = actor;
      sube("pending");
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "unapprove") {
      if (job.status !== "pending")
        return this.responder(res, 409, { error: "conflict", status: job.status });
      sube("pending_approval");
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "reopen") {
      if (job.status !== "rejected" || job.trashed_at)
        return this.responder(res, 409, { error: "conflict", status: job.status });
      delete job.rejected_by;
      delete job.rejection_reason;
      sube("pending_approval");
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "retry") {
      if (job.status !== "failed" || job.trashed_at)
        return this.responder(res, 409, { error: "conflict", status: job.status });
      delete job.error;
      sube("pending_approval");
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "reject") {
      if (job.status !== "pending_approval")
        return this.responder(res, 409, { error: "conflict", status: job.status });
      if (typeof cuerpo?.reason !== "string" || !cuerpo.reason.trim()) {
        return this.responder(res, 422, {
          error: "validation_error",
          issues: [{ path: "reason", message: "El motivo es obligatorio" }],
        });
      }
      job.rejected_by = actor;
      job.rejection_reason = cuerpo.reason;
      sube("rejected");
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "trash") {
      if (job.status === "processing" || job.trashed_at)
        return this.responder(res, 409, { error: "conflict", status: job.status });
      job.trashed_at = new Date().toISOString();
      job.trashed_from_status = job.status;
      sube();
      return this.conEtag(res, job);
    }
    if (metodo === "POST" && accion === "restore") {
      if (!job.trashed_at)
        return this.responder(res, 409, { error: "conflict", status: job.status });
      if (job.trashed_from_status === "pending") job.status = "pending_approval";
      delete job.trashed_at;
      delete job.trashed_from_status;
      sube();
      return this.conEtag(res, job);
    }
    if (metodo === "DELETE" && !accion) {
      if (!job.trashed_at)
        return this.responder(res, 409, { error: "conflict", status: job.status });
      this.jobs = this.jobs.filter((j) => j !== job);
      return this.responder(res, 200, { id: job.id, deleted: true });
    }
    return this.responder(res, 404, { error: "not_found" });
  }
}

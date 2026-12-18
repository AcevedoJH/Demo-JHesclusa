/**
 * The gateway's TRANSLATOR: Claude Code speaks "Streamable HTTP" (one HTTP request per message,
 * the one used by `claude mcp add --transport http`) and your MCP server speaks the older SSE. Here the panel is both:
 *   - an MCP server for Claude Code (Streamable HTTP side, SESSIONLESS: each request is independent), and
 *   - an MCP client for your server (SSE side, with a shared connection; see `upstream.ts`).
 * Between the two it forwards two things: "what tools are there?" (`tools/list`) and "run this one" (`tools/call`).
 *
 * What it does NOT do: per-tool permissions, Activity logging and the request limit live in neighbouring modules.
 * What a platform server returns is passed through as it is (it is the owner's own). An EXTERNAL server
 * is reached over Streamable HTTP through the secure anti-SSRF client and what it announces is bounded (it is not trusted).
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import type { Servidor } from "../http/contexto";
import { ErrorHttp } from "../http/errores";
import { marcarSiCambio } from "../confianza/reconfirmacion";
import { acotarListaExterna, aHerramientaExterna, fetchDeExterno } from "../mcp/sondaExterna";
import { contextoTokenMcp } from "../http/manejadoresCola";
import { registrarActividad, type EntradaActividad } from "./actividad";
import type { ContextoGateway } from "./autenticar";
import { filtrarHerramientas, herramientaPermitida } from "./permisos";
import { PoolUpstream, TIEMPO_LLAMADA_MS, type DestinoUpstream } from "./upstream";

/** Maximum size of a request to the gateway (MCP messages are small; media does not travel through here). */
export const MAX_CUERPO_BYTES = 1_000_000;

/** One connection pool per application server (created the first time it is used). */
const pools = new WeakMap<Servidor, PoolUpstream>();
export function poolDe(srv: Servidor): PoolUpstream {
  let p = pools.get(srv);
  if (!p) {
    p = new PoolUpstream();
    pools.set(srv, p);
  }
  return p;
}

/** Address and token of this server's MCP, or `503` if the server does not have them (registered before the gateway existed). */
function destinoDe(srv: Servidor, ctx: ContextoGateway): DestinoUpstream {
  return destinoDeServidor(srv, ctx.servidor);
}

/** The same, from the server's row (also used by the panel's tool explorer). */
export function destinoDeServidor(
  srv: Pick<Servidor, "boveda" | "bd" | "fetchExterno">,
  servidor: ContextoGateway["servidor"],
): DestinoUpstream {
  if (!servidor.urlMcp || !servidor.tokenMcpCifrado)
    throw new ErrorHttp(503, "server_not_configured");
  const base = {
    id: servidor.id,
    urlMcp: servidor.urlMcp,
    token: srv.boveda.descifrar(servidor.tokenMcpCifrado, contextoTokenMcp(servidor.id)),
  };
  // The multipurpose MCP (the platform's own service, internal network) speaks Streamable HTTP at `/mcp`, not the older
  // SSE of the Instagram servers: it is handed the normal `fetch` so the pool uses that transport.
  if (servidor.tipo === "multipurpose")
    return { ...base, fetch: srv.fetchExterno ?? globalThis.fetch };
  if (servidor.origen !== "external") return base;
  // An EXTERNAL server is reached ONLY through the secure client: DNS verified on every connection, no redirects,
  // time and size limits, and the token only travels to ITS host.
  if (!servidor.host) throw new ErrorHttp(503, "server_not_configured");
  return { ...base, fetch: fetchDeExterno(srv, servidor.host) };
}

/**
 * Turns whatever fails when talking to the server into an MCP error Claude Code understands, WITHOUT internal
 * details (no addresses, no tokens). If the server answered with a protocol error, it is respected.
 */
function aErrorMcp(e: unknown): McpError {
  if (e instanceof McpError && e.code !== ErrorCode.ConnectionClosed) return e;
  return new McpError(ErrorCode.InternalError, "El servidor MCP no responde");
}

/**
 * The "MCP server" Claude Code sees: it forwards tools to the real server, applying the server's per-tool
 * permissions and recording the activity (metadata only: never arguments nor responses).
 */
function crearServidorMcp(srv: Servidor, d: DestinoUpstream, ctx: ContextoGateway): Server {
  const pool = poolDe(srv);
  const politica = ctx.servidor.herramientasPermitidas ?? null;
  const anotar = (e: Pick<EntradaActividad, "accion" | "resultado"> & Partial<EntradaActividad>) =>
    registrarActividad(srv.bd, {
      propietario: ctx.token.propietario,
      servidor: ctx.servidor.id,
      token: ctx.token.id,
      ...e,
    });
  const server = new Server(
    { name: `hesclusa-${ctx.servidor.slug}`, version: "0.1.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async (req) => {
    const t0 = Date.now();
    try {
      const r = await pool.usar(d, (c) => c.listTools(req.params, { timeout: TIEMPO_LLAMADA_MS }), {
        idempotente: true,
      });
      await anotar({ accion: "tools/list", resultado: "ok", duracionMs: Date.now() - t0 });
      // An external server that NO longer announces what the person signed does not reach the agent: it is flagged and re-confirmation is requested.
      if (ctx.servidor.origen === "external" && !req.params?.cursor && !r.nextCursor) {
        const cambio = await marcarSiCambio(
          srv.bd,
          ctx.servidor,
          r.tools.map((t) => aHerramientaExterna(t as unknown as Record<string, unknown>)),
        );
        if (cambio) {
          await anotar({
            accion: "tools/list",
            resultado: "denegado",
            codigo: "reconfirmation_required",
          });
          throw new McpError(
            ErrorCode.InvalidRequest,
            "El servidor cambió sus herramientas: reconfírmalo en el panel de JHesclusa",
          );
        }
      }
      // What is not allowed is not even visible. For an external server, what it announces is also bounded (it is not trusted).
      const anunciadas = ctx.servidor.origen === "external" ? acotarListaExterna(r.tools) : r.tools;
      return { ...r, tools: filtrarHerramientas(politica, anunciadas) };
    } catch (e) {
      const error = aErrorMcp(e);
      await anotar({
        accion: "tools/list",
        resultado: "error",
        duracionMs: Date.now() - t0,
        codigo: String(error.code),
      });
      throw error;
    }
  });
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const nombre = req.params.name;
    const herramienta = nombre.slice(0, 120);
    // Per-tool permissions: a tool that is not allowed does NOT reach the server.
    if (!herramientaPermitida(politica, nombre)) {
      await anotar({
        accion: "tools/call",
        herramienta,
        resultado: "denegado",
        codigo: "tool_not_allowed",
      });
      throw new McpError(
        ErrorCode.InvalidParams,
        `La herramienta «${herramienta}» no está permitida`,
      );
    }
    const t0 = Date.now();
    try {
      const r = await pool.usar(
        d,
        (c) => c.callTool(req.params, undefined, { timeout: TIEMPO_LLAMADA_MS }),
        { idempotente: false },
      );
      // An error OF THE TOOL (isError) also counts as an "error" in the activity.
      await anotar({
        accion: "tools/call",
        herramienta,
        resultado: r.isError ? "error" : "ok",
        duracionMs: Date.now() - t0,
        ...(r.isError ? { codigo: "tool_error" } : {}),
      });
      return r;
    } catch (e) {
      const error = aErrorMcp(e);
      await anotar({
        accion: "tools/call",
        herramienta,
        resultado: "error",
        duracionMs: Date.now() - t0,
        codigo: String(error.code),
      });
      throw error;
    }
  });
  return server;
}

/** Handles an already AUTHENTICATED gateway request. */
export async function atenderMcp(
  req: Request,
  srv: Servidor,
  ctx: ContextoGateway,
): Promise<Response> {
  // The gateway offers no event stream nor sessions (each message is a POST request): for GET and DELETE the
  // protocol says to answer 405 (so Claude Code does not keep retrying a channel that does not exist).
  if (req.method !== "POST") throw new ErrorHttp(405, "method_not_allowed");
  const destino = destinoDe(srv, ctx);
  const largo = Number(req.headers.get("content-length") ?? "0");
  if (largo > MAX_CUERPO_BYTES) throw new ErrorHttp(413, "payload_too_large");

  const server = crearServidorMcp(srv, destino, ctx);
  // Sessionless (each request is independent) and JSON responses (there is no stream to keep open).
  const transporte = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: MAX_CUERPO_BYTES,
  });
  await server.connect(transporte);
  try {
    return await transporte.handleRequest(req);
  } finally {
    await server.close().catch(() => undefined);
  }
}

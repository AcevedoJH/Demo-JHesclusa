/**
 * El TRADUCTOR del gateway (BE-7 paso 7.4): Claude Code habla «Streamable HTTP» (una petición HTTP por mensaje,
 * la que usa `claude mcp add --transport http`) y tu servidor MCP habla el SSE antiguo. Aquí el panel es a la vez:
 *   - un servidor MCP para Claude Code (lado Streamable HTTP, SIN sesión: cada petición es independiente), y
 *   - un cliente MCP para tu servidor (lado SSE, con una conexión compartida; ver `upstream.ts`).
 * Entre ambos reenvía dos cosas: «¿qué herramientas hay?» (`tools/list`) y «ejecuta esta» (`tools/call`).
 *
 * Qué NO hace (todavía): permisos por herramienta, registro de Actividad y límite de peticiones (paso 7.5).
 * Lo que devuelve un servidor de la plataforma se pasa tal cual (es del propio titular). Un servidor EXTERNO (BE-6)
 * se alcanza por Streamable HTTP a través del cliente seguro anti-SSRF y lo que anuncia se acota (no es de fiar).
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

/** Tamaño máximo de una petición al gateway (los mensajes MCP son pequeños; un medio no viaja por aquí). */
export const MAX_CUERPO_BYTES = 1_000_000;

/** Un grupo de conexiones por servidor de la aplicación (se crea la primera vez que se usa). */
const pools = new WeakMap<Servidor, PoolUpstream>();
export function poolDe(srv: Servidor): PoolUpstream {
  let p = pools.get(srv);
  if (!p) {
    p = new PoolUpstream();
    pools.set(srv, p);
  }
  return p;
}

/** Dirección y token del MCP de este servidor, o `503` si el servidor no los tiene (alta anterior al gateway). */
function destinoDe(srv: Servidor, ctx: ContextoGateway): DestinoUpstream {
  return destinoDeServidor(srv, ctx.servidor);
}

/** Lo mismo a partir de la fila del servidor (lo usa también el explorador de herramientas del panel). */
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
  // El MCP multiuso (servicio propio de la plataforma, red interna) habla Streamable HTTP en `/mcp`, no el SSE
  // antiguo de los servidores de Instagram: se le pasa el `fetch` normal para que el pool use ese transporte.
  if (servidor.tipo === "multipurpose")
    return { ...base, fetch: srv.fetchExterno ?? globalThis.fetch };
  if (servidor.origen !== "external") return base;
  // Un servidor EXTERNO se alcanza SOLO por el cliente seguro: DNS verificado en cada conexión, sin redirecciones,
  // límites de tiempo y tamaño, y el token solo viaja a SU host.
  if (!servidor.host) throw new ErrorHttp(503, "server_not_configured");
  return { ...base, fetch: fetchDeExterno(srv, servidor.host) };
}

/**
 * Convierte lo que falle al hablar con el servidor en un error MCP que Claude Code entiende, SIN detalles
 * internos (ni direcciones, ni tokens). Si el servidor respondió con un error de protocolo, se respeta.
 */
function aErrorMcp(e: unknown): McpError {
  if (e instanceof McpError && e.code !== ErrorCode.ConnectionClosed) return e;
  return new McpError(ErrorCode.InternalError, "El servidor MCP no responde");
}

/**
 * El «servidor MCP» que ve Claude Code: reenvía herramientas al servidor de verdad, aplicando los permisos por
 * herramienta del servidor y anotando la actividad (solo metadatos: nunca argumentos ni respuestas).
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
      // Un externo que YA no anuncia lo que la persona firmó no llega al agente: se marca y se pide reconfirmar.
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
      // Lo que no está permitido ni se ve. De un servidor externo, además, se acota lo que anuncia (no es de fiar).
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
    // Permisos por herramienta: una no permitida NO llega al servidor.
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
      // Un error DE LA HERRAMIENTA (isError) también cuenta como «error» en la actividad.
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

/** Atiende una petición ya AUTENTICADA del gateway. */
export async function atenderMcp(
  req: Request,
  srv: Servidor,
  ctx: ContextoGateway,
): Promise<Response> {
  // El gateway no ofrece flujo de eventos ni sesiones (cada mensaje es una petición POST): para GET y DELETE, el
  // protocolo manda contestar 405 (así Claude Code no se queda reintentando un canal que no existe).
  if (req.method !== "POST") throw new ErrorHttp(405, "method_not_allowed");
  const destino = destinoDe(srv, ctx);
  const largo = Number(req.headers.get("content-length") ?? "0");
  if (largo > MAX_CUERPO_BYTES) throw new ErrorHttp(413, "payload_too_large");

  const server = crearServidorMcp(srv, destino, ctx);
  // Sin sesión (cada petición es independiente) y respuesta en JSON (no hay flujo que mantener abierto).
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

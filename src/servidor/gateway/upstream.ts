/**
 * Gateway connections TOWARDS the MCP servers (the "client" side of the translator).
 *
 * Your Instagram MCP server speaks the older SSE transport (`GET /sse` + `POST /messages`): one long connection
 * per client. If the gateway opened one for every Claude Code call, it would use up the server's sessions
 * (`MAX_SSE_SESSIONS`) and be slow. That is why it keeps **ONE shared connection per server**:
 *  - it is opened the first time it is needed (and several simultaneous calls share that same opening);
 *  - it is reused while alive; if the server closes it or it fails, it is discarded and opened again;
 *  - it closes itself after a while unused (`INACTIVO_MS`), so as not to leave sessions hanging.
 *
 * The server's real token (`MCP_AUTH_TOKEN`) only leaves from here towards THAT server: it never goes back to Claude Code.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { sinCanalGet } from "../mcp/sondaExterna";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

export interface DestinoUpstream {
  /** Server id in the database (key of the shared connection). */
  id: string;
  /** INTERNAL address of the MCP, e.g. `http://recuperafit-instagram-mcp:3000`. */
  urlMcp: string;
  /** `MCP_AUTH_TOKEN`, already decrypted. */
  token: string;
  /**
   * EXTERNAL servers only: the secure `fetch` (anti-SSRF, anchored to its host) used to talk to them.
   * If present, the connection is Streamable HTTP; if not, the older SSE of the platform's servers.
   */
  fetch?: typeof fetch;
}

/** Maximum time to open the connection (SSE + `initialize`). */
export const TIEMPO_CONEXION_MS = 10_000;
/** Maximum time of a tool call (publishing to Instagram can take a while). */
export const TIEMPO_LLAMADA_MS = 60_000;
/** Unused for this long, the connection is closed. */
export const INACTIVO_MS = 5 * 60_000;

interface Entrada {
  promesa: Promise<Client>;
  cerrar: () => Promise<void>;
  temporizador?: ReturnType<typeof setTimeout>;
}

/**
 * Did the failure happen BEFORE the server accepted the request (it could not even be sent)? Then repeating it is
 * safe: it never ran. A PROTOCOL error (`McpError`: server response, timeout,
 * connection closed after the request was already sent) is NOT of this kind: the tool may have run.
 */
function fallaAntesDeEnviar(e: unknown): boolean {
  return e instanceof Error && !(e instanceof McpError);
}

function esConexionCerrada(e: unknown): boolean {
  return e instanceof McpError && e.code === ErrorCode.ConnectionClosed;
}

export class PoolUpstream {
  private conexiones = new Map<string, Entrada>();

  /** Opens a new connection (separate so it can be replaced in tests). */
  protected abrir(d: DestinoUpstream, alCerrarse: () => void): Entrada {
    const base = d.urlMcp.replace(/\/+$/, "");
    const cabeceras = { authorization: `Bearer ${d.token}` };
    const transporte: Transport = d.fetch
      ? new StreamableHTTPClientTransport(new URL(d.urlMcp), {
          requestInit: { headers: cabeceras },
          fetch: sinCanalGet(d.fetch),
        })
      : new SSEClientTransport(new URL(`${base}/sse`), {
          requestInit: { headers: cabeceras },
          // The event channel (`GET /sse`) also carries the token.
          eventSourceInit: {
            fetch: (url, init) =>
              fetch(url, {
                ...init,
                headers: { ...Object.fromEntries(new Headers(init?.headers)), ...cabeceras },
              }),
          },
        });
    const cliente = new Client(
      { name: "hesclusa-gateway", version: "0.1.0" },
      { capabilities: {} },
    );
    cliente.onclose = alCerrarse;
    // Any transport error (the SSE channel was cut, an unreadable response…) leaves the connection in doubt:
    // it is closed so the next call opens a clean one (SSE would reconnect by itself with another session).
    cliente.onerror = () => void cliente.close().catch(() => undefined);
    const promesa = cliente
      .connect(transporte, { timeout: TIEMPO_CONEXION_MS })
      .then(() => cliente);
    return { promesa, cerrar: () => cliente.close() };
  }

  /** The server's shared connection (opens it if needed). */
  private async cliente(d: DestinoUpstream): Promise<Client> {
    let entrada = this.conexiones.get(d.id);
    if (!entrada) {
      const nueva: Entrada = this.abrir(d, () => {
        // It closed (by the server, the network or inactivity): the next call opens another.
        if (this.conexiones.get(d.id) === nueva) this.conexiones.delete(d.id);
        if (nueva.temporizador) clearTimeout(nueva.temporizador);
      });
      entrada = nueva;
      this.conexiones.set(d.id, nueva);
      // If it does not even manage to open, it does not stay in the map.
      nueva.promesa.catch(() => {
        if (this.conexiones.get(d.id) === nueva) this.conexiones.delete(d.id);
      });
    }
    const c = await entrada.promesa;
    // Each use restarts the inactivity period.
    if (entrada.temporizador) clearTimeout(entrada.temporizador);
    entrada.temporizador = setTimeout(() => void this.descartar(d.id), INACTIVO_MS);
    entrada.temporizador.unref?.();
    return c;
  }

  private async descartar(id: string): Promise<void> {
    const entrada = this.conexiones.get(id);
    if (!entrada) return;
    this.conexiones.delete(id);
    if (entrada.temporizador) clearTimeout(entrada.temporizador);
    await entrada.cerrar().catch(() => undefined);
  }

  /**
   * Runs `f` with the server's connection. If the connection was broken, it discards it and repeats ONCE with a new one
   * (an MCP restart should not be noticed by the caller), but only if repeating is SAFE:
   *  - `idempotente` (e.g. listing tools): it is also repeated if the connection closed halfway;
   *  - an action that changes things (publishing): only if the failure came before sending it; if it may have run,
   *    the error reaches the caller (better a warning than a duplicated post).
   */
  async usar<T>(
    d: DestinoUpstream,
    f: (c: Client) => Promise<T>,
    opciones: { idempotente: boolean },
  ): Promise<T> {
    try {
      return await f(await this.cliente(d));
    } catch (e) {
      const repetible = fallaAntesDeEnviar(e) || (opciones.idempotente && esConexionCerrada(e));
      if (!repetible) {
        if (esConexionCerrada(e)) await this.descartar(d.id);
        throw e;
      }
      await this.descartar(d.id);
      return await f(await this.cliente(d));
    }
  }

  /** Closes the shared connection of ONE server (e.g. when the person disconnects it). The next call would open another. */
  async cerrarServidor(id: string): Promise<void> {
    await this.descartar(id);
  }

  /** Closes all the connections (when stopping the server and in tests). */
  async cerrarTodo(): Promise<void> {
    await Promise.all([...this.conexiones.keys()].map((id) => this.descartar(id)));
  }

  /** How many connections are open (for tests and observability). */
  get abiertas(): number {
    return this.conexiones.size;
  }
}

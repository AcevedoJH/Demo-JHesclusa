/**
 * Conexiones del gateway HACIA los servidores MCP (el lado «cliente» del traductor, BE-7 paso 7.4).
 *
 * Tu servidor MCP de Instagram habla el transporte SSE antiguo (`GET /sse` + `POST /messages`): una conexión
 * larga por cliente. Si el gateway abriera una por cada llamada de Claude Code, gastaría las sesiones del
 * servidor (`MAX_SSE_SESSIONS`) y sería lento. Por eso mantiene **UNA conexión compartida por servidor**:
 *  - se abre la primera vez que hace falta (y varias llamadas a la vez comparten esa misma apertura);
 *  - se reutiliza mientras viva; si el servidor la cierra o falla, se descarta y se vuelve a abrir;
 *  - se cierra sola tras un rato sin uso (`INACTIVO_MS`), para no dejar sesiones colgadas.
 *
 * El token real del servidor (`MCP_AUTH_TOKEN`) solo sale de aquí hacia ESE servidor: nunca vuelve a Claude Code.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { sinCanalGet } from "../mcp/sondaExterna";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

export interface DestinoUpstream {
  /** Id del servidor en la base de datos (clave de la conexión compartida). */
  id: string;
  /** Dirección INTERNA del MCP, p. ej. `http://recuperafit-instagram-mcp:3000`. */
  urlMcp: string;
  /** `MCP_AUTH_TOKEN` ya descifrado. */
  token: string;
  /**
   * Solo servidores EXTERNOS: el `fetch` seguro (anti-SSRF, anclado a su host) por el que se habla con ellos.
   * Si está, la conexión es Streamable HTTP; si no, el SSE antiguo de los servidores de la plataforma.
   */
  fetch?: typeof fetch;
}

/** Tiempo máximo para abrir la conexión (SSE + `initialize`). */
export const TIEMPO_CONEXION_MS = 10_000;
/** Tiempo máximo de una llamada a una herramienta (publicar en Instagram puede tardar). */
export const TIEMPO_LLAMADA_MS = 60_000;
/** Sin uso durante este tiempo, la conexión se cierra. */
export const INACTIVO_MS = 5 * 60_000;

interface Entrada {
  promesa: Promise<Client>;
  cerrar: () => Promise<void>;
  temporizador?: ReturnType<typeof setTimeout>;
}

/**
 * ¿El fallo ocurrió ANTES de que el servidor aceptara la petición (no se pudo ni enviar)? Entonces repetirla es
 * seguro: no llegó a ejecutarse. Un error de PROTOCOLO (`McpError`: respuesta del servidor, plazo agotado,
 * conexión cerrada con la petición ya enviada) NO es de este tipo: la herramienta pudo ejecutarse.
 */
function fallaAntesDeEnviar(e: unknown): boolean {
  return e instanceof Error && !(e instanceof McpError);
}

function esConexionCerrada(e: unknown): boolean {
  return e instanceof McpError && e.code === ErrorCode.ConnectionClosed;
}

export class PoolUpstream {
  private conexiones = new Map<string, Entrada>();

  /** Abre una conexión nueva (aparte para poder sustituirla en las pruebas). */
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
          // El canal de eventos (`GET /sse`) también lleva el token.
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
    // Cualquier error del transporte (el canal SSE se cortó, una respuesta ilegible…) deja la conexión en duda:
    // se cierra para que la siguiente llamada abra una limpia (el SSE se reconectaría solo con otra sesión).
    cliente.onerror = () => void cliente.close().catch(() => undefined);
    const promesa = cliente
      .connect(transporte, { timeout: TIEMPO_CONEXION_MS })
      .then(() => cliente);
    return { promesa, cerrar: () => cliente.close() };
  }

  /** La conexión compartida del servidor (la abre si hace falta). */
  private async cliente(d: DestinoUpstream): Promise<Client> {
    let entrada = this.conexiones.get(d.id);
    if (!entrada) {
      const nueva: Entrada = this.abrir(d, () => {
        // Se cerró (por el servidor, por la red o por inactividad): la próxima llamada abre otra.
        if (this.conexiones.get(d.id) === nueva) this.conexiones.delete(d.id);
        if (nueva.temporizador) clearTimeout(nueva.temporizador);
      });
      entrada = nueva;
      this.conexiones.set(d.id, nueva);
      // Si ni siquiera llega a abrirse, no se queda en el mapa.
      nueva.promesa.catch(() => {
        if (this.conexiones.get(d.id) === nueva) this.conexiones.delete(d.id);
      });
    }
    const c = await entrada.promesa;
    // Cada uso reinicia el plazo de inactividad.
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
   * Ejecuta `f` con la conexión del servidor. Si la conexión estaba rota, la descarta y repite UNA vez con otra
   * nueva (un reinicio del MCP no debe notarlo quien llama), pero solo si es SEGURO repetir:
   *  - `idempotente` (p. ej. listar herramientas): se repite también si la conexión se cerró a mitad;
   *  - una acción que cambia cosas (publicar): solo si el fallo fue antes de enviarla; si pudo haberse ejecutado,
   *    el error llega a quien llamó (mejor un aviso que una publicación duplicada).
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

  /** Cierra la conexión compartida de UN servidor (p. ej. cuando la persona lo desconecta). La siguiente llamada abriría otra. */
  async cerrarServidor(id: string): Promise<void> {
    await this.descartar(id);
  }

  /** Cierra todas las conexiones (al parar el servidor y en las pruebas). */
  async cerrarTodo(): Promise<void> {
    await Promise.all([...this.conexiones.keys()].map((id) => this.descartar(id)));
  }

  /** Cuántas conexiones hay abiertas (para las pruebas y la observabilidad). */
  get abiertas(): number {
    return this.conexiones.size;
  }
}

/**
 * Probe of an EXTERNAL MCP server: it connects over Streamable HTTP, asks for its tool list
 * and returns it already validated and with its fingerprint. EVERYTHING the server says is treated as untrusted:
 * names with strict format, caps on count and size; nothing is interpreted or executed.
 * Network egress goes through the secure client (anti-SSRF), anchored to the registered host.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Servidor } from "../http/contexto";
import { ErrorDestino } from "../seguridad/destinoExterno";
import { crearFetchSeguro } from "../seguridad/fetchSeguro";
import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";
import { huellaHerramientas, type HerramientaExterna } from "../confianza/huella";

export const MAX_HERRAMIENTAS_EXTERNO = 100;
export const MAX_BYTES_HERRAMIENTAS = 512 * 1024;
export const MAX_PAGINAS = 5;
export const PLAZO_SONDA_MS = 20_000;
const NOMBRE_VALIDO = /^[A-Za-z0-9_.-]{1,64}$/;

export type MotivoSonda =
  | "unreachable"
  | "token_rejected"
  | "not_mcp"
  | "too_many_tools"
  | "tools_too_large"
  | "invalid_tool_name"
  | "duplicate_tool_name"
  | "timeout";

export class ErrorSonda extends Error {
  constructor(
    public readonly motivo: MotivoSonda,
    public readonly destino?: ErrorDestino,
  ) {
    super(motivo);
    this.name = "ErrorSonda";
  }
}

/**
 * After connecting, the SDK opens a `GET` channel for server notifications. The panel does not need it (each
 * request is independent and there is nothing to listen to) and a channel left open indefinitely would clash with the
 * inactivity limits: `405` is answered locally, which the protocol understands as "this server does not offer it".
 */
export function sinCanalGet(f: typeof fetch): typeof fetch {
  return (entrada, init) =>
    (init?.method ?? "GET").toUpperCase() === "GET"
      ? Promise.resolve(new Response(null, { status: 405 }))
      : f(entrada, init);
}

/** The `fetch` used to talk to an external server: the tests' one if there is one; otherwise the secure client anchored to its host. */
export function fetchDeExterno(
  srv: Pick<Servidor, "bd" | "fetchExterno">,
  host: string,
): typeof fetch {
  return (
    srv.fetchExterno ??
    crearFetchSeguro({ hostFijo: host, hostBloqueado: (h) => hostEstaBloqueado(srv.bd, h) })
  );
}

/**
 * What an external server announces in EVERY `tools/list` is bounded before passing it to the agent: only names with
 * valid format and no repeats, a maximum of tools, descriptions and schemas with a cap. (The underlying control
 * against changes is the fingerprint + re-confirmation; this prevents an oversized or malformed response from reaching the agent.)
 */
export function acotarListaExterna<
  T extends { name: string; description?: string; inputSchema: unknown },
>(tools: readonly T[]): T[] {
  const vistos = new Set<string>();
  const salida: T[] = [];
  for (const t of tools) {
    if (salida.length >= MAX_HERRAMIENTAS_EXTERNO) break;
    if (typeof t.name !== "string" || !NOMBRE_VALIDO.test(t.name) || vistos.has(t.name)) continue;
    vistos.add(t.name);
    const esquema =
      JSON.stringify(t.inputSchema ?? {}).length <= 50_000 ? t.inputSchema : { type: "object" };
    salida.push({ ...t, description: (t.description ?? "").slice(0, 2_000), inputSchema: esquema });
  }
  return salida;
}

export interface ResultadoSonda {
  herramientas: HerramientaExterna[];
  huella: string;
  nombreServidor: string | null;
  versionServidor: string | null;
}

/** The normalised shape of a tool (the same at registration, health and gateway: so fingerprints match). */
export function aHerramientaExterna(h: Record<string, unknown>): HerramientaExterna {
  return {
    name: String(h.name),
    description: typeof h.description === "string" ? h.description : "",
    inputSchema: h.inputSchema ?? null,
  };
}

/** Validates and normalises the list an external server announces (pure function, tested separately). */
export function validarHerramientas(
  crudas: ReadonlyArray<Record<string, unknown>>,
): HerramientaExterna[] {
  if (crudas.length > MAX_HERRAMIENTAS_EXTERNO) throw new ErrorSonda("too_many_tools");
  const vistos = new Set<string>();
  const salida: HerramientaExterna[] = [];
  for (const h of crudas) {
    const nombre = h.name;
    if (typeof nombre !== "string" || !NOMBRE_VALIDO.test(nombre))
      throw new ErrorSonda("invalid_tool_name");
    if (vistos.has(nombre)) throw new ErrorSonda("duplicate_tool_name");
    vistos.add(nombre);
    salida.push(aHerramientaExterna(h));
  }
  if (Buffer.byteLength(JSON.stringify(salida)) > MAX_BYTES_HERRAMIENTAS)
    throw new ErrorSonda("tools_too_large");
  return salida;
}

export async function sondearExterno(
  url: string,
  token: string,
  fetchSeguro: typeof fetch,
  plazoMs: number = PLAZO_SONDA_MS,
): Promise<ResultadoSonda> {
  const cliente = new Client({ name: "hesclusa-sonda", version: "1.0.0" }, { capabilities: {} });
  const transporte = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: sinCanalGet(fetchSeguro),
  });
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new ErrorSonda("timeout")), plazoMs);
  });
  try {
    return await Promise.race([
      (async (): Promise<ResultadoSonda> => {
        await cliente.connect(transporte);
        const crudas: Array<Record<string, unknown>> = [];
        let cursor: string | undefined;
        for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
          const r = await cliente.listTools(cursor ? { cursor } : undefined);
          crudas.push(...(r.tools as unknown as Array<Record<string, unknown>>));
          if (crudas.length > MAX_HERRAMIENTAS_EXTERNO) throw new ErrorSonda("too_many_tools");
          cursor = r.nextCursor;
          if (!cursor) break;
        }
        if (cursor) throw new ErrorSonda("too_many_tools");
        const herramientas = validarHerramientas(crudas);
        const v = cliente.getServerVersion();
        return {
          herramientas,
          huella: huellaHerramientas(herramientas),
          nombreServidor: v?.name?.slice(0, 80) ?? null,
          versionServidor: v?.version?.slice(0, 40) ?? null,
        };
      })(),
      limite,
    ]);
  } catch (e) {
    throw traducir(e);
  } finally {
    clearTimeout(temporizador);
    void cliente.close().catch(() => undefined);
  }
}

function traducir(e: unknown): ErrorSonda {
  if (e instanceof ErrorSonda) return e;
  const destino = buscarDestino(e);
  if (destino) return new ErrorSonda("unreachable", destino);
  // It answered 200 but with another content type (a web page, for instance): it is not an MCP server.
  if (e instanceof Error && /unexpected content type/i.test(e.message))
    return new ErrorSonda("not_mcp");
  if (e instanceof StreamableHTTPError) {
    if (e.code === 401 || e.code === 403) return new ErrorSonda("token_rejected");
    if (e.code === 404 || e.code === 405 || e.code === 406 || e.code === 415)
      return new ErrorSonda("not_mcp");
    return new ErrorSonda("unreachable");
  }
  // The SDK throws protocol errors (McpError, invalid JSON…) when it receives something that is not MCP.
  const nombre = e instanceof Error ? e.name : "";
  if (nombre === "McpError" || nombre === "SyntaxError" || /ZodError/.test(nombre))
    return new ErrorSonda("not_mcp");
  return new ErrorSonda("unreachable");
}

/** The destination error (anti-SSRF) may come wrapped by the SDK: it is searched for in the chain of causes. */
function buscarDestino(e: unknown): ErrorDestino | undefined {
  for (let actual: unknown = e, n = 0; actual && n < 5; n++) {
    if (actual instanceof ErrorDestino) return actual;
    actual = (actual as { cause?: unknown }).cause;
  }
  return undefined;
}

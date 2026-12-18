/**
 * Tools announced by an MCP server, for the panel's explorer. They are REALLY requested from the server with the same MCP
 * client (and the same shared connection) the gateway uses: there is no separate list.
 *
 * What a server says is text written by another program: it is bounded (number, name, description and schema)
 * before being sent to the browser, which in addition always shows it as text (never as HTML).
 */
import type { Servidor } from "../http/contexto";
import { destinoDeServidor, poolDe } from "./traductor";
import { TIEMPO_CONEXION_MS } from "./upstream";
import type { servidoresMcp } from "../bd/esquema";

type FilaServidor = typeof servidoresMcp.$inferSelect;

export interface HerramientaAnunciada {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export const MAX_HERRAMIENTAS = 200;
export const MAX_PAGINAS = 5;
export const MAX_DESCRIPCION = 2_000;
export const MAX_ESQUEMA_CARACTERES = 50_000;

/** Asks the server for its tool list (follows the protocol's pagination, with a cap) and bounds it. */
export async function anunciarHerramientas(
  srv: Pick<Servidor, "boveda" | "bd" | "fetchExterno">,
  fila: FilaServidor & { urlMcp: string | null },
  pool = poolDe(srv as Servidor),
): Promise<HerramientaAnunciada[]> {
  const destino = destinoDeServidor(srv, fila);
  const salida: HerramientaAnunciada[] = [];
  let cursor: string | undefined;
  for (let pagina = 0; pagina < MAX_PAGINAS && salida.length < MAX_HERRAMIENTAS; pagina++) {
    const r = await pool.usar(
      destino,
      (c) => c.listTools(cursor ? { cursor } : undefined, { timeout: TIEMPO_CONEXION_MS }),
      { idempotente: true },
    );
    for (const h of r.tools) {
      if (salida.length >= MAX_HERRAMIENTAS) break;
      const esquema = h.inputSchema as Record<string, unknown>;
      salida.push({
        name: h.name.slice(0, 120),
        description: (h.description ?? "").slice(0, MAX_DESCRIPCION),
        // A huge schema is not sent whole: it is replaced by an empty one rather than overwhelm the browser.
        input_schema:
          JSON.stringify(esquema ?? {}).length <= MAX_ESQUEMA_CARACTERES ? (esquema ?? {}) : {},
      });
    }
    cursor = r.nextCursor;
    if (!cursor) break;
  }
  return salida;
}

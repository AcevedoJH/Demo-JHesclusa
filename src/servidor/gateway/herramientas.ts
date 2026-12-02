/**
 * Herramientas que anuncia un servidor MCP, para el explorador del panel (BE-5, paso 5.3). Se piden al servidor DE
 * VERDAD con el mismo cliente MCP (y la misma conexión compartida) que usa el gateway: no hay una lista aparte.
 *
 * Lo que dice un servidor es texto que escribe otro programa: se acota (número, nombre, descripción y esquema)
 * antes de mandarlo al navegador, que además lo muestra siempre como texto (nunca como HTML).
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

/** Pide al servidor su lista de herramientas (sigue la paginación del protocolo, con tope) y la acota. */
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
        // Un esquema enorme no se manda entero: se sustituye por uno vacío antes que saturar el navegador.
        input_schema:
          JSON.stringify(esquema ?? {}).length <= MAX_ESQUEMA_CARACTERES ? (esquema ?? {}) : {},
      });
    }
    cursor = r.nextCursor;
    if (!cursor) break;
  }
  return salida;
}

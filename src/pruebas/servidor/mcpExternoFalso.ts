/**
 * Servidor MCP EXTERNO falso (Streamable HTTP, respuestas JSON) que se inyecta como `fetch`: así las pruebas no
 * abren puertos ni dependen del DNS. Registra lo que recibe para comprobar a qué host y con qué credencial se llamó.
 */
export interface HerramientaFalsa {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

export const TOKEN_EXTERNO_PRUEBA = "token-del-servidor-externo-de-prueba";

export class McpExternoFalso {
  herramientas: unknown[] = [
    {
      name: "leer_notas",
      description: "Lee notas",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "crear_nota",
      description: "Crea una nota",
      inputSchema: { type: "object", properties: { t: { type: "string" } } },
    },
  ];
  /** Credencial que acepta; otra → 401. */
  tokenAceptado: string | null = TOKEN_EXTERNO_PRUEBA;
  /** Si se define, se responde con este estado HTTP a todo (p. ej. 500, 404). */
  estadoForzado: number | null = null;
  /** Si es true, responde algo que NO es MCP. */
  respuestaBasura = false;
  /** Si se define, la petición falla con este error (p. ej. de destino). */
  error: Error | null = null;
  /** Paginación: lista de páginas; si no, una sola. */
  paginas: unknown[][] | null = null;
  llamadas: Array<{ url: string; metodo: string; autorizacion: string | null; rpc?: string }> = [];
  /** Lo que recibió `tools/call` (nombre y argumentos). */
  ejecuciones: Array<{ name: string; args: unknown }> = [];

  readonly fetch: typeof fetch = async (entrada, init) => {
    const url = String(entrada);
    const metodo = (init?.method ?? "GET").toUpperCase();
    const cab = new Headers(init?.headers);
    const cuerpo =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as {
            id?: number;
            method?: string;
            params?: { cursor?: string; name?: string; arguments?: unknown };
          })
        : undefined;
    this.llamadas.push({
      url,
      metodo,
      autorizacion: cab.get("authorization"),
      rpc: cuerpo?.method,
    });
    if (this.error) throw this.error;
    if (this.estadoForzado) return new Response("x", { status: this.estadoForzado });
    if (
      this.tokenAceptado !== null &&
      cab.get("authorization") !== `Bearer ${this.tokenAceptado}`
    ) {
      return new Response("no", { status: 401 });
    }
    if (metodo === "DELETE") return new Response(null, { status: 200 });
    if (metodo !== "POST" || !cuerpo) return new Response(null, { status: 405 });
    if (this.respuestaBasura)
      return new Response("<html>hola</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    const json = (resultado: unknown) =>
      new Response(JSON.stringify({ jsonrpc: "2.0", id: cuerpo.id, result: resultado }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    switch (cuerpo.method) {
      case "initialize":
        return json({
          protocolVersion: "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "notas-falso", version: "2.3.1" },
        });
      case "notifications/initialized":
        return new Response(null, { status: 202 });
      case "tools/list": {
        if (this.paginas) {
          const i = cuerpo.params?.cursor ? Number(cuerpo.params.cursor) : 0;
          return json({
            tools: this.paginas[i],
            ...(i + 1 < this.paginas.length ? { nextCursor: String(i + 1) } : {}),
          });
        }
        return json({ tools: this.herramientas });
      }
      case "tools/call":
        this.ejecuciones.push({
          name: String(cuerpo.params?.name),
          args: cuerpo.params?.arguments,
        });
        return json({ content: [{ type: "text", text: `ejecutada: ${cuerpo.params?.name}` }] });
      default:
        return new Response(null, { status: 202 });
    }
  };
}

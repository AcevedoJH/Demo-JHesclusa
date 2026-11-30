/**
 * Un servidor MCP FALSO que habla el transporte SSE antiguo, construido con el propio SDK de MCP (igual que
 * tu servidor de Instagram real): `GET /sse` (canal de eventos, con Bearer) + `POST /messages?sessionId=…`.
 * Sirve para probar el traductor del gateway de punta a punta, con el protocolo de verdad.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";
import { TOKEN_MCP_PRUEBA } from "./mcpFalso";

export class UpstreamSdkFalso {
  /** Cuántas conexiones SSE se han abierto en total (para comprobar que se reutiliza una sola). */
  conexiones = 0;
  /** Lo que ha recibido cada herramienta. */
  llamadas: { nombre: string; args: unknown }[] = [];
  /** Cabeceras `Authorization` que han llegado a `/sse` y a `/messages`. */
  autorizaciones: string[] = [];
  private servidor!: Server;
  private activas = new Map<string, SSEServerTransport>();
  puerto = 0;

  constructor(
    private readonly herramientaExtra = "echo",
    readonly token = TOKEN_MCP_PRUEBA,
  ) {}

  get url(): string {
    return `http://127.0.0.1:${this.puerto}`;
  }

  async iniciar(puerto = 0): Promise<void> {
    this.servidor = createServer((req, res) => void this.atender(req, res));
    await new Promise<void>((ok) => this.servidor.listen(puerto, "127.0.0.1", ok));
    this.puerto = (this.servidor.address() as AddressInfo).port;
  }

  async cerrar(): Promise<void> {
    this.cortarConexiones();
    this.servidor.closeAllConnections();
    await new Promise<void>((ok) => this.servidor.close(() => ok()));
  }

  /** Cierra los canales SSE abiertos (como si se reiniciara el contenedor del MCP). */
  cortarConexiones(): void {
    for (const t of this.activas.values()) void t.close().catch(() => undefined);
    this.activas.clear();
  }

  get abiertas(): number {
    return this.activas.size;
  }

  private nuevoMcp(): McpServer {
    const mcp = new McpServer({ name: "mcp-sdk-falso", version: "1.0.0" });
    mcp.registerTool(
      this.herramientaExtra,
      { description: "Devuelve el texto recibido", inputSchema: { texto: z.string() } },
      async (args) => {
        this.llamadas.push({ nombre: this.herramientaExtra, args });
        return { content: [{ type: "text" as const, text: `eco: ${args.texto}` }] };
      },
    );
    mcp.registerTool(
      "falla",
      { description: "Responde con un error de herramienta" },
      async () => ({
        content: [{ type: "text" as const, text: "no se pudo publicar" }],
        isError: true,
      }),
    );
    // Una acción que «se ejecuta» pero cuya respuesta se pierde porque la conexión se corta a mitad.
    mcp.registerTool("corta", { description: "Se ejecuta y corta la conexión" }, async () => {
      this.llamadas.push({ nombre: "corta", args: {} });
      this.cortarConexiones();
      await new Promise((r) => setTimeout(r, 200));
      return { content: [{ type: "text" as const, text: "hecho" }] };
    });
    return mcp;
  }

  private async atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://interno");
    if (req.method === "GET" && url.pathname === "/healthz") {
      res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
      return;
    }
    const auth = req.headers.authorization ?? "";
    if (url.pathname === "/sse" || url.pathname === "/messages") this.autorizaciones.push(auth);
    if (auth !== `Bearer ${this.token}`) {
      res.writeHead(auth ? 403 : 401).end();
      return;
    }
    if (req.method === "GET" && url.pathname === "/sse") {
      const transporte = new SSEServerTransport("/messages", res);
      this.activas.set(transporte.sessionId, transporte);
      this.conexiones += 1;
      res.on("close", () => this.activas.delete(transporte.sessionId));
      await this.nuevoMcp().connect(transporte);
      return;
    }
    if (req.method === "POST" && url.pathname === "/messages") {
      const t = this.activas.get(url.searchParams.get("sessionId") ?? "");
      if (!t) {
        res.writeHead(404).end();
        return;
      }
      await t.handlePostMessage(req, res);
      return;
    }
    res.writeHead(404).end();
  }
}

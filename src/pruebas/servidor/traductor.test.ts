// @vitest-environment node
// Traductor del gateway (BE-7, paso 7.4): un cliente MCP de verdad (Streamable HTTP, como Claude Code) habla con
// el gateway, y el gateway habla con un servidor MCP de verdad que usa SSE antiguo.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { tokensGateway, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { pasarelaMcp } from "@/servidor/gateway/pasarela";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import { MAX_CUERPO_BYTES, poolDe } from "@/servidor/gateway/traductor";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
import { UpstreamSdkFalso } from "./mcpUpstreamFalso";
import { crearServidorPrueba, ORIGEN } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idTitular: string;
let upstream: UpstreamSdkFalso;
const clientes: Client[] = [];

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  upstream = new UpstreamSdkFalso();
  await upstream.iniciar();
  await registrar(idTitular, "instagram", upstream.url);
});
afterEach(async () => {
  for (const c of clientes.splice(0)) await c.close().catch(() => undefined);
  await poolDe(srv).cerrarTodo();
  await upstream.cerrar();
  await cerrarBd();
});

const registrar = (
  propietario: string,
  slug: string,
  urlMcp: string | undefined,
  tokenMcp = TOKEN_MCP_PRUEBA,
) =>
  registrarServidorCola(bd, srv.boveda, {
    propietario,
    nombre: `Servidor ${slug}`,
    slug,
    urlAdmin: "http://127.0.0.1:1",
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    ...(urlMcp ? { urlMcp, tokenMcp } : {}),
  });

/** Un token de gateway de verdad para esa persona (se inserta su huella, como haría la ruta de crear). */
async function tokenDe(propietario: string, todos = true): Promise<string> {
  const token = generarToken();
  await bd.insert(tokensGateway).values({
    propietario,
    nombre: "prueba",
    huella: huellaDe(token),
    todos,
  });
  return token;
}

/** Un cliente MCP de verdad (el mismo SDK que usa Claude Code) conectado al gateway, sin red: en el mismo proceso. */
async function conectar(token: string, slug = "instagram"): Promise<Client> {
  const cliente = new Client({ name: "claude-code-de-prueba", version: "1.0.0" });
  const transporte = new StreamableHTTPClientTransport(new URL(`${ORIGEN}/mcp/${slug}`), {
    fetch: (url, init) => pasarelaMcp(new Request(url, init), srv, slug),
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await cliente.connect(transporte);
  clientes.push(cliente);
  return cliente;
}

describe("Claude Code (Streamable HTTP) ⇄ servidor MCP (SSE antiguo)", () => {
  it("el apretón de manos funciona y las herramientas del servidor aparecen al otro lado", async () => {
    const c = await conectar(await tokenDe(idTitular));
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["corta", "echo", "falla"]);
    expect(tools.find((t) => t.name === "echo")?.description).toBe("Devuelve el texto recibido");
    expect(c.getServerVersion()?.name).toBe("hesclusa-instagram");
  });

  it("ejecutar una herramienta llega al servidor con sus argumentos y devuelve su respuesta", async () => {
    const c = await conectar(await tokenDe(idTitular));
    const r = await c.callTool({ name: "echo", arguments: { texto: "hola" } });
    expect(r.content).toEqual([{ type: "text", text: "eco: hola" }]);
    expect(upstream.llamadas).toEqual([{ nombre: "echo", args: { texto: "hola" } }]);
  });

  it("un error de la herramienta (isError) y una herramienta que no existe llegan tal cual", async () => {
    const c = await conectar(await tokenDe(idTitular));
    const fallo = await c.callTool({ name: "falla", arguments: {} });
    expect(fallo.isError).toBe(true);
    expect(fallo.content).toEqual([{ type: "text", text: "no se pudo publicar" }]);
    // Una herramienta inexistente: el servidor lo cuenta como error de herramienta, y el gateway lo respeta.
    const ausente = await c.callTool({ name: "no-existe", arguments: {} });
    expect(ausente.isError).toBe(true);
    expect(JSON.stringify(ausente.content)).toContain("no-existe");
  });
});

describe("una sola conexión compartida hacia el servidor", () => {
  it("varias llamadas y varios clientes reutilizan UNA conexión SSE", async () => {
    const token = await tokenDe(idTitular);
    const a = await conectar(token);
    const b = await conectar(token);
    await a.listTools();
    await Promise.all([
      a.callTool({ name: "echo", arguments: { texto: "1" } }),
      b.callTool({ name: "echo", arguments: { texto: "2" } }),
      b.listTools(),
    ]);
    expect(upstream.conexiones).toBe(1);
    expect(poolDe(srv).abiertas).toBe(1);
  });

  it("si el servidor corta la conexión (reinicio), la siguiente llamada abre otra sin que Claude Code lo note", async () => {
    const c = await conectar(await tokenDe(idTitular));
    await c.callTool({ name: "echo", arguments: { texto: "antes" } });
    upstream.cortarConexiones();
    await new Promise((r) => setTimeout(r, 100));
    const r = await c.callTool({ name: "echo", arguments: { texto: "después" } });
    expect(r.content).toEqual([{ type: "text", text: "eco: después" }]);
    expect(upstream.conexiones).toBe(2);
  });

  it("una acción que pudo ejecutarse y cuya respuesta se perdió NO se repite (nada de publicar dos veces)", async () => {
    const c = await conectar(await tokenDe(idTitular));
    await c.listTools();
    const fallo = await c.callTool({ name: "corta", arguments: {} }).catch((e: unknown) => e);
    expect(fallo).toBeInstanceOf(McpError);
    expect(upstream.llamadas.filter((l) => l.nombre === "corta")).toHaveLength(1);
    // Y la conexión estropeada se descarta: la siguiente llamada funciona.
    const siguiente = await c.callTool({ name: "echo", arguments: { texto: "sigue" } });
    expect(siguiente.content).toEqual([{ type: "text", text: "eco: sigue" }]);
  });

  it("el token del servidor viaja en el canal SSE y en cada mensaje, y NUNCA llega a Claude Code", async () => {
    const tokenGateway = await tokenDe(idTitular);
    const c = await conectar(tokenGateway);
    const lista = await c.listTools();
    expect(upstream.autorizaciones.length).toBeGreaterThanOrEqual(2);
    expect(new Set(upstream.autorizaciones)).toEqual(new Set([`Bearer ${TOKEN_MCP_PRUEBA}`]));
    // Lo que ve el cliente no contiene ni el token del servidor ni su dirección interna.
    const visto = JSON.stringify(lista) + JSON.stringify(c.getServerCapabilities());
    expect(visto).not.toContain(TOKEN_MCP_PRUEBA);
    expect(visto).not.toContain(upstream.url);
  });
});

describe("cuando el servidor falla, Claude Code recibe un error limpio", () => {
  it("servidor caído: error MCP genérico, sin dirección ni token", async () => {
    const c = await conectar(await tokenDe(idTitular));
    await c.listTools();
    await upstream.cerrar();
    await poolDe(srv).cerrarTodo();
    const error = await c
      .callTool({ name: "echo", arguments: { texto: "x" } })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(McpError);
    const mensaje = (error as McpError).message;
    expect(mensaje).toContain("El servidor MCP no responde");
    expect(mensaje).not.toContain(TOKEN_MCP_PRUEBA);
    expect(mensaje).not.toContain("127.0.0.1");
    // El `afterEach` vuelve a cerrar el servidor falso: se crea otro para que no falle.
    upstream = new UpstreamSdkFalso();
    await upstream.iniciar();
  });

  it("token del servidor equivocado: no se puede conectar y el error no revela nada", async () => {
    await registrar(idTitular, "mal-token", upstream.url, "x".repeat(40));
    const c = await conectar(await tokenDe(idTitular), "mal-token");
    const error = await c.listTools().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(McpError);
    expect((error as McpError).message).not.toContain("x".repeat(40));
    expect((error as McpError).message).not.toContain(upstream.url);
  });
});

describe("aislamiento entre personas (multiusuario)", () => {
  it("el mismo slug en dos personas va a SU servidor, no al del otro", async () => {
    const otro = new UpstreamSdkFalso("otra-herramienta");
    await otro.iniciar();
    try {
      await bd
        .insert(user)
        .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
      await registrar("otra", "instagram", otro.url);
      const mia = await conectar(await tokenDe(idTitular));
      const suya = await conectar(await tokenDe("otra"));
      expect((await mia.listTools()).tools.map((t) => t.name).sort()).toEqual([
        "corta",
        "echo",
        "falla",
      ]);
      expect((await suya.listTools()).tools.map((t) => t.name).sort()).toEqual([
        "corta",
        "falla",
        "otra-herramienta",
      ]);
      await suya.callTool({ name: "otra-herramienta", arguments: { texto: "x" } });
      expect(otro.llamadas).toHaveLength(1);
      expect(upstream.llamadas).toHaveLength(0);
    } finally {
      await poolDe(srv).cerrarTodo();
      await otro.cerrar();
    }
  });
});

describe("límites y configuración", () => {
  const post = (token: string, slug: string, cuerpo: string, extra: Record<string, string> = {}) =>
    pasarelaMcp(
      new Request(`${ORIGEN}/mcp/${slug}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...extra,
        },
        body: cuerpo,
      }),
      srv,
      slug,
    );

  it("cada petición es independiente: un tools/list suelto (sin initialize antes) también responde", async () => {
    const r = await post(
      await tokenDe(idTitular),
      "instagram",
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    );
    expect(r.status).toBe(200);
    const cuerpo = await r.json();
    expect(cuerpo.result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "corta",
      "echo",
      "falla",
    ]);
  });

  it("un servidor registrado antes del gateway (sin dirección MCP) da 503 server_not_configured", async () => {
    await registrar(idTitular, "antiguo", undefined);
    const r = await post(await tokenDe(idTitular), "antiguo", "{}");
    expect([r.status, (await r.json()).code]).toEqual([503, "server_not_configured"]);
  });

  it("una petición demasiado grande se rechaza con 413 antes de leerla", async () => {
    const r = await post(await tokenDe(idTitular), "instagram", "{}", {
      "content-length": String(MAX_CUERPO_BYTES + 1),
    });
    expect([r.status, (await r.json()).code]).toEqual([413, "payload_too_large"]);
  });

  it("GET y DELETE dan 405 (el gateway es de una petición por mensaje, sin flujo ni sesión)", async () => {
    const token = await tokenDe(idTitular);
    for (const metodo of ["GET", "DELETE"]) {
      const r = await pasarelaMcp(
        new Request(`${ORIGEN}/mcp/instagram`, {
          method: metodo,
          headers: { authorization: `Bearer ${token}`, accept: "text/event-stream" },
        }),
        srv,
        "instagram",
      );
      expect([r.status, r.headers.get("allow")], metodo).toEqual([405, "POST"]);
    }
    expect(upstream.conexiones).toBe(0);
  });
});

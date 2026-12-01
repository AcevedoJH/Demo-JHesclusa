// @vitest-environment node
// Explorador de herramientas real (BE-5, paso 5.3): el panel pide la lista al servidor MCP de verdad.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaHerramientas, aHerramienta } from "@/datos/http/esquemas";
import { servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import {
  MAX_DESCRIPCION,
  MAX_ESQUEMA_CARACTERES,
  MAX_HERRAMIENTAS,
  anunciarHerramientas,
} from "@/servidor/gateway/herramientas";
import { poolDe } from "@/servidor/gateway/traductor";
import type { PoolUpstream } from "@/servidor/gateway/upstream";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
import { UpstreamSdkFalso } from "./mcpUpstreamFalso";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idTitular: string;
let idServidor: string;
let upstream: UpstreamSdkFalso;
let admin: McpFalso;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  upstream = new UpstreamSdkFalso();
  await upstream.iniciar();
  admin = new McpFalso();
  await admin.iniciar();
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: admin.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    urlMcp: upstream.url,
    tokenMcp: TOKEN_MCP_PRUEBA,
  }));
});
afterEach(async () => {
  await poolDe(srv).cerrarTodo();
  await upstream.cerrar();
  await admin.cerrar();
  await cerrarBd();
});

async function entrar(con2fa = true): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  if (con2fa) await activarDosFactoresDelTitular(bd);
  return c;
}
const ruta = (sid = idServidor) => ({ params: { sid } });
const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0];
const nombres = (items: { name: string }[]) => items.map((h) => h.name).sort();

describe("GET /servers/:sid/tools", () => {
  it("devuelve las herramientas del servidor de verdad, con su esquema, y guarda cuántas son", async () => {
    const r = await (await entrar()).pedir("GET /servers/:sid/tools", undefined, ruta());
    expect(r.status).toBe(200);
    expect(nombres(r.cuerpo.items)).toEqual(["corta", "echo", "falla"]);
    const echo = r.cuerpo.items.find((h: { name: string }) => h.name === "echo");
    expect(echo.description).toBe("Devuelve el texto recibido");
    expect(echo.input_schema).toMatchObject({ type: "object", properties: { texto: {} } });
    expect((await fila()).herramientasN).toBe(3);
    // Lo que valida y traduce el navegador.
    const parseado = EsquemaHerramientas.parse(r.cuerpo);
    expect(parseado.items.every((h) => h.allowed)).toBe(true);
    expect(aHerramienta(parseado.items[0]!).permitida).toBe(true);
  });

  it("marca como no permitidas las que el servidor tiene fuera de su política de permisos (sin ocultarlas)", async () => {
    await bd.update(servidoresMcp).set({ herramientasPermitidas: ["echo"] });
    const c = await entrar();
    const r = await c.pedir("GET /servers/:sid/tools", undefined, ruta());
    const porNombre = Object.fromEntries(
      r.cuerpo.items.map((h: { name: string; allowed: boolean }) => [h.name, h.allowed]),
    );
    expect(porNombre).toEqual({ echo: true, falla: false, corta: false });
    // Con la lista vacía, ninguna.
    await bd.update(servidoresMcp).set({ herramientasPermitidas: [] });
    const vacia = await c.pedir("GET /servers/:sid/tools", undefined, ruta());
    expect(vacia.cuerpo.items.every((h: { allowed: boolean }) => !h.allowed)).toBe(true);
  });

  it("reutiliza la conexión compartida del gateway (no abre una sesión nueva en cada consulta)", async () => {
    const c = await entrar();
    for (let i = 0; i < 4; i++) await c.pedir("GET /servers/:sid/tools", undefined, ruta());
    expect(upstream.conexiones).toBe(1);
  });

  it("si el servidor no responde da un 502 genérico, sin direcciones ni tokens", async () => {
    await upstream.cerrar();
    upstream = new UpstreamSdkFalso();
    const c = await entrar();
    const r = await c.pedir("GET /servers/:sid/tools", undefined, ruta());
    expect([r.status, r.cuerpo.code]).toEqual([502, "upstream_error"]);
    expect(JSON.stringify(r.cuerpo)).not.toContain("127.0.0.1");
    expect(JSON.stringify(r.cuerpo)).not.toContain(TOKEN_MCP_PRUEBA);
    await upstream.iniciar(); // para que el cierre de afterEach no falle
  });

  it("con el token del MCP mal puesto da un 502 genérico", async () => {
    await bd.update(servidoresMcp).set({ urlMcp: upstream.url });
    const otro = new UpstreamSdkFalso("echo", "t".repeat(40));
    await otro.iniciar();
    await bd.update(servidoresMcp).set({ urlMcp: otro.url });
    const r = await (await entrar()).pedir("GET /servers/:sid/tools", undefined, ruta());
    expect([r.status, r.cuerpo.code]).toEqual([502, "upstream_error"]);
    await otro.cerrar();
  });

  it("un servidor sin dirección del MCP (alta anterior al gateway) da 503 server_not_configured", async () => {
    await bd.update(servidoresMcp).set({ urlMcp: null, tokenMcpCifrado: null });
    const r = await (await entrar()).pedir("GET /servers/:sid/tools", undefined, ruta());
    expect([r.status, r.cuerpo.code]).toEqual([503, "server_not_configured"]);
  });

  it("un servidor desconectado por la persona no se consulta: 409 server_disconnected", async () => {
    await bd.update(servidoresMcp).set({ conectado: false });
    const r = await (await entrar()).pedir("GET /servers/:sid/tools", undefined, ruta());
    expect([r.status, r.cuerpo.code]).toEqual([409, "server_disconnected"]);
    expect(upstream.conexiones).toBe(0);
  });

  it("solo el dueño: el de otra persona o un id raro dan 404; sin sesión, 401", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const { id: ajeno } = await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Ajeno",
      slug: "ajeno",
      urlAdmin: admin.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
      urlMcp: upstream.url,
      tokenMcp: TOKEN_MCP_PRUEBA,
    });
    const c = await entrar();
    for (const sid of [ajeno, "no-es-un-id"]) {
      const r = await c.pedir("GET /servers/:sid/tools", undefined, ruta(sid));
      expect([r.status, r.cuerpo.code], sid).toEqual([404, "not_found"]);
    }
    const sin = await new ClientePrueba(srv).pedir("GET /servers/:sid/tools", undefined, ruta());
    expect(sin.status).toBe(401);
    expect(upstream.conexiones).toBe(0); // ni siquiera se llegó a consultar
  });
});

describe("POST /servers/:sid/health-check refresca el recuento de herramientas", () => {
  it("al comprobar, si responde, la lista de servidores ya dice cuántas herramientas tiene", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /servers")).cuerpo.items[0].tools_count).toBeNull();
    await bd.update(servidoresMcp).set({
      ultimaComprobacion: new Date(Date.now() - 60_000),
    });
    const r = await c.pedir("POST /servers/:sid/health-check", {}, ruta());
    expect(r.cuerpo).toMatchObject({ status: "online", tools_count: 3 });
    expect((await c.pedir("GET /servers")).cuerpo.items[0].tools_count).toBe(3);
  });

  it("si no se pueden pedir las herramientas, la comprobación igualmente responde y deja el recuento anterior", async () => {
    const c = await entrar();
    await bd.update(servidoresMcp).set({
      herramientasN: 7,
      urlMcp: "http://127.0.0.1:1",
      ultimaComprobacion: new Date(Date.now() - 60_000),
    });
    const r = await c.pedir("POST /servers/:sid/health-check", {}, ruta());
    expect([r.status, r.cuerpo.status, r.cuerpo.tools_count]).toEqual([200, "online", 7]);
  });
});

describe("anunciarHerramientas: lo que dice el servidor se acota", () => {
  const pool = (paginas: { tools: unknown[]; nextCursor?: string }[]) =>
    ({
      usar: async (_d: unknown, f: (c: unknown) => Promise<unknown>) =>
        f({
          listTools: async (p?: { cursor?: string }) => paginas[p?.cursor ? Number(p.cursor) : 0],
        }),
    }) as unknown as PoolUpstream;
  const herramienta = (name: string, extra: object = {}) => ({
    name,
    inputSchema: { type: "object" },
    ...extra,
  });

  it("sigue la paginación del protocolo", async () => {
    const lista = await anunciarHerramientas(
      srv,
      await fila(),
      pool([{ tools: [herramienta("a")], nextCursor: "1" }, { tools: [herramienta("b")] }]),
    );
    expect(lista.map((h) => h.name)).toEqual(["a", "b"]);
  });

  it("recorta nombres y descripciones largos y no manda un esquema enorme", async () => {
    const enorme = {
      type: "object",
      properties: { x: { description: "y".repeat(MAX_ESQUEMA_CARACTERES) } },
    };
    const lista = await anunciarHerramientas(
      srv,
      await fila(),
      pool([
        {
          tools: [
            herramienta("n".repeat(500), { description: "d".repeat(MAX_DESCRIPCION + 500) }),
            herramienta("grande", { inputSchema: enorme }),
          ],
        },
      ]),
    );
    expect(lista[0]!.name).toHaveLength(120);
    expect(lista[0]!.description).toHaveLength(MAX_DESCRIPCION);
    expect(lista[1]!.input_schema).toEqual({});
  });

  it("pone un tope al número de herramientas, aunque el servidor siga ofreciendo más páginas", async () => {
    const pagina = (i: number) => ({
      tools: Array.from({ length: 100 }, (_, k) => herramienta(`h${i}-${k}`)),
      nextCursor: String(i + 1),
    });
    const lista = await anunciarHerramientas(
      srv,
      await fila(),
      pool([pagina(0), pagina(1), pagina(2), pagina(3), pagina(4)]),
    );
    expect(lista).toHaveLength(MAX_HERRAMIENTAS);
  });
});

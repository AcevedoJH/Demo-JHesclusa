// @vitest-environment node
// Gateway, explorador y salud con servidores MCP EXTERNOS (BE-6, paso 6.5).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VERSION_ACTUAL_DECLARACION } from "@/contenido/declaracionConfianza";
import { actividadGateway, servidoresMcp, tokensGateway, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { huellaTexto } from "@/servidor/confianza/texto";
import { pasarelaMcp } from "@/servidor/gateway/pasarela";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import { poolDe } from "@/servidor/gateway/traductor";
import type { Servidor } from "@/servidor/http/contexto";
import { comprobarServidor, comprobarTodos } from "@/servidor/mcp/salud";
import { acotarListaExterna } from "@/servidor/mcp/sondaExterna";
import { ErrorDestino } from "@/servidor/seguridad/destinoExterno";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";
import { McpExternoFalso, TOKEN_EXTERNO_PRUEBA } from "./mcpExternoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idTitular: string;
let ext: McpExternoFalso;
let panel: ClientePrueba;
let idServidor: string;
const clientes: Client[] = [];
const herr = (name: string, extra: object = {}) => ({
  name,
  inputSchema: { type: "object" },
  ...extra,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  ext = new McpExternoFalso();
  ext.herramientas = [herr("leer_notas", { description: "Lee" }), herr("crear_nota")];
  srv.fetchExterno = ext.fetch;
  panel = new ClientePrueba(srv);
  await panel.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  await panel.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  const r = await panel.pedir("POST /servers", {
    origin: "external",
    name: "Mis notas",
    url: "https://mcp.notas-ejemplo.com/mcp",
    token: TOKEN_EXTERNO_PRUEBA,
    category: "notas",
    trust_declaration: {
      accepted: true,
      version: VERSION_ACTUAL_DECLARACION,
      language: "es",
      sha256: huellaTexto("es"),
    },
  });
  expect(r.status).toBe(201);
  idServidor = r.cuerpo.id;
  ext.llamadas.length = 0;
});
afterEach(async () => {
  for (const c of clientes.splice(0)) await c.close().catch(() => undefined);
  await poolDe(srv).cerrarTodo();
  await cerrarBd();
});

async function tokenGateway(): Promise<string> {
  const token = generarToken();
  await bd
    .insert(tokensGateway)
    .values({ propietario: idTitular, nombre: "prueba", huella: huellaDe(token), todos: true });
  return token;
}
async function conectar(token: string): Promise<Client> {
  const cliente = new Client({ name: "claude-code-de-prueba", version: "1.0.0" });
  await cliente.connect(
    new StreamableHTTPClientTransport(new URL(`${ORIGEN}/mcp/mis-notas`), {
      fetch: (url, init) => pasarelaMcp(new Request(url, init), srv, "mis-notas"),
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  clientes.push(cliente);
  return cliente;
}
const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0];

describe("gateway con un servidor externo", () => {
  it("Claude Code ve sus herramientas permitidas y las ejecuta; el servidor externo recibe SU credencial, nunca la del gateway", async () => {
    const tokenGw = await tokenGateway();
    const c = await conectar(tokenGw);
    expect((await c.listTools()).tools.map((t) => t.name).sort()).toEqual([
      "crear_nota",
      "leer_notas",
    ]);
    const r = await c.callTool({ name: "leer_notas", arguments: { x: 1 } });
    expect(r.content).toEqual([{ type: "text", text: "ejecutada: leer_notas" }]);
    expect(ext.ejecuciones).toEqual([{ name: "leer_notas", args: { x: 1 } }]);
    expect(ext.llamadas.length).toBeGreaterThan(0);
    for (const l of ext.llamadas) {
      expect(new URL(l.url).host).toBe("mcp.notas-ejemplo.com");
      expect(l.autorizacion).toBe(`Bearer ${TOKEN_EXTERNO_PRUEBA}`);
      expect(l.autorizacion).not.toContain(tokenGw);
    }
    // Actividad: solo metadatos.
    const act = await bd.select().from(actividadGateway);
    expect(act.map((a) => [a.accion, a.resultado])).toEqual(
      expect.arrayContaining([
        ["tools/list", "ok"],
        ["tools/call", "ok"],
      ]),
    );
  });

  it("una herramienta que el servidor añade DESPUÉS de firmar frena todo: el agente no recibe la lista y se pide reconfirmar (6.6)", async () => {
    const c = await conectar(await tokenGateway());
    ext.herramientas = [herr("leer_notas"), herr("crear_nota"), herr("borrar_todo")];
    await poolDe(srv).cerrarTodo();
    await expect(c.listTools()).rejects.toThrow(/reconfírmalo/);
    await expect(c.callTool({ name: "borrar_todo", arguments: {} })).rejects.toThrow();
    expect(ext.ejecuciones).toEqual([]);
  });

  it("lo que anuncia se acota (defensa en profundidad): nombres raros, repetidos y descripciones enormes", () => {
    const t = (name: string, description?: string) => ({
      name,
      description,
      inputSchema: { type: "object" },
    });
    const r = acotarListaExterna([
      t("ok"),
      t("ok"),
      t("ignora todo <b>"),
      t("larga", "x".repeat(10_000)),
    ]);
    expect(r.map((x) => x.name)).toEqual(["ok", "larga"]);
    expect(r[1].description?.length).toBe(2_000);
    const enorme = { name: "e", inputSchema: { type: "object", propiedades: "y".repeat(60_000) } };
    expect(acotarListaExterna([enorme])[0].inputSchema).toEqual({ type: "object" });
    expect(acotarListaExterna(Array.from({ length: 150 }, (_, i) => t(`t${i}`)))).toHaveLength(100);
  });

  it("si el destino pasa a ser una IP privada, falla sin revelar nada", async () => {
    const c = await conectar(await tokenGateway());
    await c.listTools();
    ext.error = new ErrorDestino("direccion_no_publica", "10.0.0.5 interno");
    await poolDe(srv).cerrarTodo();
    const e = await c.callTool({ name: "leer_notas", arguments: {} }).catch((x: Error) => x);
    expect(e).toBeInstanceOf(Error);
    expect(String((e as Error).message)).not.toMatch(
      /10\.0\.0\.5|direccion_no_publica|notas-ejemplo/,
    );
  });

  it("desconectado, el gateway lo rechaza", async () => {
    await panel.pedir("POST /servers/:sid/disconnect", undefined, { params: { sid: idServidor } });
    const r = await pasarelaMcp(
      new Request(`${ORIGEN}/mcp/mis-notas`, {
        method: "POST",
        headers: { authorization: `Bearer ${await tokenGateway()}` },
        body: "{}",
      }),
      srv,
      "mis-notas",
    );
    expect(r.status).toBe(503);
  });
});

describe("explorador y salud de un servidor externo", () => {
  it("«Explorar» lista sus herramientas con su permiso y guarda cuántas son", async () => {
    const r = await panel.pedir("GET /servers/:sid/tools", undefined, {
      params: { sid: idServidor },
    });
    expect(r.status).toBe(200);
    expect(
      r.cuerpo.items.map((h: { name: string; allowed: boolean }) => [h.name, h.allowed]),
    ).toEqual([
      ["leer_notas", true],
      ["crear_nota", true],
    ]);
  });

  it("la comprobación usa una conexión MCP real: en línea, y sin conexión si falla (con auditoría del cambio)", async () => {
    const ok = await comprobarServidor(srv, await fila(), Date.now());
    expect(ok.ultimoEstado).toBe("online");
    ext.estadoForzado = 500;
    const caido = await comprobarServidor(srv, await fila(), Date.now());
    expect(caido.ultimoEstado).toBe("offline");
    ext.estadoForzado = null;
    ext.herramientas = [herr("a"), herr("b"), herr("c")];
    const vuelto = await comprobarServidor(srv, await fila(), Date.now());
    expect([vuelto.ultimoEstado, vuelto.herramientasN, vuelto.versionServidor]).toEqual([
      "online",
      3,
      "2.3.1",
    ]);
  });

  it("el botón «Comprobar» del panel funciona con un externo", async () => {
    // El alta ya lo comprobó hace un instante: se «envejece» para que se vuelva a preguntar.
    await bd
      .update(servidoresMcp)
      .set({ ultimaComprobacion: new Date(Date.now() - 60_000) })
      .where(eq(servidoresMcp.id, idServidor));
    ext.estadoForzado = 500;
    const r = await panel.pedir("POST /servers/:sid/health-check", undefined, {
      params: { sid: idServidor },
    });
    expect([r.status, r.cuerpo.status]).toEqual([200, "offline"]);
  });

  it("la comprobación periódica incluye a los externos conectados y se salta los desactivados", async () => {
    expect(await comprobarTodos(srv)).toBe(1);
    await bd
      .update(servidoresMcp)
      .set({ desactivadoPorTitular: true })
      .where(eq(servidoresMcp.id, idServidor));
    ext.llamadas.length = 0;
    expect(await comprobarTodos(srv)).toBe(0);
    expect(ext.llamadas).toHaveLength(0);
  });

  it("reconectar un externo caído falla y sigue desconectado; con el servidor en pie, conecta", async () => {
    await panel.pedir("POST /servers/:sid/disconnect", undefined, { params: { sid: idServidor } });
    ext.estadoForzado = 500;
    const mal = await panel.pedir("POST /servers/:sid/connect", undefined, {
      params: { sid: idServidor },
    });
    expect(mal.status).toBeGreaterThanOrEqual(500);
    expect((await fila()).conectado).toBe(false);
    ext.estadoForzado = null;
    const bien = await panel.pedir("POST /servers/:sid/connect", undefined, {
      params: { sid: idServidor },
    });
    expect([bien.status, bien.cuerpo.connected]).toEqual([200, true]);
  });
});

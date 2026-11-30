// @vitest-environment node
// Control del gateway (BE-7, paso 7.5): permisos por herramienta, actividad del agente y límite de peticiones.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  actividadGateway,
  auditoria,
  servidoresMcp,
  tokensGateway,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { purgarActividad, registrarActividad, RETENCION_DIAS } from "@/servidor/gateway/actividad";
import { LimitadorGateway } from "@/servidor/gateway/limite";
import { filtrarHerramientas, herramientaPermitida } from "@/servidor/gateway/permisos";
import { fijarLimitador, pasarelaMcp } from "@/servidor/gateway/pasarela";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import { poolDe } from "@/servidor/gateway/traductor";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
import { UpstreamSdkFalso } from "./mcpUpstreamFalso";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idTitular: string;
let idServidor: string;
let upstream: UpstreamSdkFalso;
const clientes: Client[] = [];

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  upstream = new UpstreamSdkFalso();
  await upstream.iniciar();
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram",
    slug: "instagram",
    urlAdmin: "http://127.0.0.1:1",
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    urlMcp: upstream.url,
    tokenMcp: TOKEN_MCP_PRUEBA,
  }));
});
afterEach(async () => {
  for (const c of clientes.splice(0)) await c.close().catch(() => undefined);
  await poolDe(srv).cerrarTodo();
  await upstream.cerrar();
  await cerrarBd();
  vi.restoreAllMocks();
});

async function tokenDe(propietario: string): Promise<{ token: string; id: string }> {
  const token = generarToken();
  const [fila] = await bd
    .insert(tokensGateway)
    .values({ propietario, nombre: "Mi portátil", huella: huellaDe(token), todos: true })
    .returning();
  return { token, id: fila.id };
}

async function conectar(token: string): Promise<Client> {
  const cliente = new Client({ name: "claude-code-de-prueba", version: "1.0.0" });
  await cliente.connect(
    new StreamableHTTPClientTransport(new URL(`${ORIGEN}/mcp/instagram`), {
      fetch: (url, init) => pasarelaMcp(new Request(url, init), srv, "instagram"),
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  clientes.push(cliente);
  return cliente;
}

/** El titular entra al panel (con o sin 2FA) para tocar la política y leer la actividad. */
async function panel(con2fa = true): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  if (con2fa) await activarDosFactoresDelTitular(bd);
  return c;
}
const ruta = (sid = idServidor) => ({ params: { sid } });
const nombres = (lista: { tools: { name: string }[] }) => lista.tools.map((t) => t.name).sort();

describe("permisos por herramienta: lógica", () => {
  it("null = todas; lista = solo esas; vacía = ninguna", () => {
    const todas = [{ name: "a" }, { name: "b" }, { name: "c" }];
    expect(filtrarHerramientas(null, todas)).toHaveLength(3);
    expect(filtrarHerramientas(["b"], todas)).toEqual([{ name: "b" }]);
    expect(filtrarHerramientas([], todas)).toEqual([]);
    expect(herramientaPermitida(null, "x")).toBe(true);
    expect(herramientaPermitida(["a"], "b")).toBe(false);
    expect(herramientaPermitida([], "a")).toBe(false);
  });
});

describe("permisos por herramienta: en el gateway", () => {
  it("sin política se ven todas; con una lista solo se ven esas y las demás NO llegan al servidor", async () => {
    const { token } = await tokenDe(idTitular);
    const c = await conectar(token);
    expect(nombres(await c.listTools())).toEqual(["corta", "echo", "falla"]);

    const p = await panel();
    const r = await p.pedir("PUT /servers/:sid/tool-policy", { allowed: ["echo"] }, ruta());
    expect([r.status, r.cuerpo]).toEqual([200, { allowed: ["echo"] }]);

    // Surte efecto en la SIGUIENTE petición, sin reiniciar nada.
    expect(nombres(await c.listTools())).toEqual(["echo"]);
    const ok = await c.callTool({ name: "echo", arguments: { texto: "hola" } });
    expect(ok.content).toEqual([{ type: "text", text: "eco: hola" }]);
    const error = await c.callTool({ name: "corta", arguments: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(McpError);
    expect((error as McpError).message).toContain("no está permitida");
    expect(upstream.llamadas.map((l) => l.nombre)).toEqual(["echo"]); // «corta» nunca llegó
  });

  it("una herramienta NUEVA del servidor queda bloqueada hasta que se añada; lista vacía = ninguna", async () => {
    const { token } = await tokenDe(idTitular);
    const c = await conectar(token);
    const p = await panel();
    await p.pedir("PUT /servers/:sid/tool-policy", { allowed: ["echo", "no-existe-aún"] }, ruta());
    expect(nombres(await c.listTools())).toEqual(["echo"]);
    await p.pedir("PUT /servers/:sid/tool-policy", { allowed: [] }, ruta());
    expect(nombres(await c.listTools())).toEqual([]);
    await p.pedir("PUT /servers/:sid/tool-policy", { allowed: null }, ruta());
    expect(nombres(await c.listTools())).toEqual(["corta", "echo", "falla"]);
  });
});

describe("permisos por herramienta: la ruta de la política", () => {
  it("GET la lee; PUT exige sesión, 2FA y CSRF, valida el cuerpo y deja la auditoría", async () => {
    expect(
      (await new ClientePrueba(srv).pedir("GET /servers/:sid/tool-policy", undefined, ruta()))
        .status,
    ).toBe(401);

    const sin2fa = await panel(false);
    const a = await sin2fa.pedir("PUT /servers/:sid/tool-policy", { allowed: ["echo"] }, ruta());
    expect([a.status, a.cuerpo.code]).toEqual([403, "two_factor_missing"]);

    const p = await panel();
    expect((await p.pedir("GET /servers/:sid/tool-policy", undefined, ruta())).cuerpo).toEqual({
      allowed: null,
    });
    const sinCsrf = await p.pedir(
      "PUT /servers/:sid/tool-policy",
      { allowed: [] },
      { ...ruta(), sinCsrf: true },
    );
    expect([sinCsrf.status, sinCsrf.cuerpo.code]).toEqual([403, "csrf_invalid"]);
    for (const cuerpo of [
      {},
      { allowed: "echo" },
      { allowed: [""] },
      { allowed: [1] },
      { allowed: ["a"], extra: 1 },
      { allowed: Array(101).fill("x") },
    ]) {
      const r = await p.pedir("PUT /servers/:sid/tool-policy", cuerpo, ruta());
      expect([r.status, r.cuerpo.code], JSON.stringify(cuerpo)).toEqual([422, "validation_failed"]);
    }
    // Los repetidos se quitan.
    const r = await p.pedir(
      "PUT /servers/:sid/tool-policy",
      { allowed: ["echo", "echo", "falla"] },
      ruta(),
    );
    expect(r.cuerpo).toEqual({ allowed: ["echo", "falla"] });
    expect((await p.pedir("GET /servers/:sid/tool-policy", undefined, ruta())).cuerpo).toEqual({
      allowed: ["echo", "falla"],
    });
    const [fila] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor));
    expect(fila.herramientasPermitidas).toEqual(["echo", "falla"]);
    const acciones = (await bd.select().from(auditoria)).map((f) => f.accion);
    expect(acciones).toContain("servidor.politica_herramientas");
  });

  it("el servidor de otra persona, o un id raro, dan 404", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const { id: ajeno } = await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Ajeno",
      slug: "ajeno",
      urlAdmin: "http://127.0.0.1:1",
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const p = await panel();
    for (const sid of [ajeno, "no-es-un-id"]) {
      for (const [clave, cuerpo] of [
        ["GET /servers/:sid/tool-policy", undefined],
        ["PUT /servers/:sid/tool-policy", { allowed: [] }],
        ["GET /servers/:sid/activity", undefined],
      ] as const) {
        const r = await p.pedir(clave, cuerpo, ruta(sid));
        expect([r.status, r.cuerpo.code], `${clave} ${sid}`).toEqual([404, "not_found"]);
      }
    }
    const [intacto] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, ajeno));
    expect(intacto.herramientasPermitidas).toBeNull();
  });
});

describe("actividad del agente", () => {
  it("anota listar, ejecutar, error de herramienta y denegada; SOLO metadatos, nunca argumentos ni respuestas", async () => {
    const { token, id: idToken } = await tokenDe(idTitular);
    const c = await conectar(token);
    await c.listTools();
    await c.callTool({ name: "echo", arguments: { texto: "TEXTO-SECRETO-DEL-AGENTE" } });
    await c.callTool({ name: "falla", arguments: {} });
    const p = await panel();
    await p.pedir("PUT /servers/:sid/tool-policy", { allowed: ["echo", "falla"] }, ruta());
    await c.callTool({ name: "corta", arguments: {} }).catch(() => undefined);

    const r = await p.pedir("GET /servers/:sid/activity", undefined, ruta());
    expect(r.status).toBe(200);
    const items = r.cuerpo.items as {
      action: string;
      tool: string | null;
      result: string;
      token_id: string;
      token_name: string;
      duration_ms: number | null;
      code: string | null;
    }[];
    // La más reciente primero.
    expect(items.map((i) => [i.action, i.tool, i.result])).toEqual([
      ["tools/call", "corta", "denegado"],
      ["tools/call", "falla", "error"],
      ["tools/call", "echo", "ok"],
      ["tools/list", null, "ok"],
    ]);
    expect(items[0]).toMatchObject({
      code: "tool_not_allowed",
      token_id: idToken,
      token_name: "Mi portátil",
    });
    expect(items[1].code).toBe("tool_error");
    expect(typeof items[2].duration_ms).toBe("number");

    // Nada del contenido: ni lo que mandó el agente ni lo que respondió la herramienta.
    const todo =
      JSON.stringify(r.cuerpo) + JSON.stringify(await bd.select().from(actividadGateway));
    expect(todo).not.toContain("TEXTO-SECRETO-DEL-AGENTE");
    expect(todo).not.toContain("eco:");
    expect(todo).not.toContain("no se pudo publicar");
  });

  it("pagina con cursor, sin repetir ni saltarse nada; valida límite y cursor", async () => {
    const { id: idToken } = await tokenDe(idTitular);
    const base = Date.now() - 60_000;
    for (let i = 0; i < 5; i++) {
      await bd.insert(actividadGateway).values({
        cuando: new Date(base + i * 1000),
        propietario: idTitular,
        servidor: idServidor,
        token: idToken,
        accion: "tools/call",
        herramienta: `h${i}`,
        resultado: "ok",
      });
    }
    const p = await panel();
    const vistos: string[] = [];
    let cursor: string | null = null;
    let paginas = 0;
    do {
      const r: Awaited<ReturnType<typeof p.pedir>> = await p.pedir(
        "GET /servers/:sid/activity",
        undefined,
        {
          ...ruta(),
          consulta: { limit: "2", ...(cursor ? { cursor } : {}) },
        },
      );
      expect(r.status).toBe(200);
      vistos.push(...r.cuerpo.items.map((i: { tool: string }) => i.tool));
      cursor = r.cuerpo.next_cursor;
      paginas += 1;
    } while (cursor && paginas < 10);
    expect(vistos).toEqual(["h4", "h3", "h2", "h1", "h0"]);
    expect(paginas).toBe(3);

    const malas: Record<string, string>[] = [
      { limit: "0" },
      { limit: "101" },
      { limit: "x" },
      { cursor: "basura" },
    ];
    for (const consulta of malas) {
      const r = await p.pedir("GET /servers/:sid/activity", undefined, { ...ruta(), consulta });
      expect([r.status, r.cuerpo.code], JSON.stringify(consulta)).toEqual([
        422,
        "validation_failed",
      ]);
    }
  });

  it("el historial se queda aunque se revoque o se borre el token", async () => {
    const { token, id } = await tokenDe(idTitular);
    await (await conectar(token)).listTools();
    await bd.delete(tokensGateway).where(eq(tokensGateway.id, id));
    const r = await (await panel()).pedir("GET /servers/:sid/activity", undefined, ruta());
    expect(r.cuerpo.items).toHaveLength(1);
    expect(r.cuerpo.items[0].token_name).toBeNull();
  });

  it(`se conserva ${RETENCION_DIAS} días: lo más antiguo se borra al registrar`, async () => {
    const { id } = await tokenDe(idTitular);
    const viejo = await bd
      .insert(actividadGateway)
      .values({
        cuando: new Date(Date.now() - (RETENCION_DIAS + 1) * 86_400_000),
        propietario: idTitular,
        servidor: idServidor,
        token: id,
        accion: "tools/list",
        resultado: "ok",
      })
      .returning();
    await registrarActividad(bd, {
      propietario: idTitular,
      servidor: idServidor,
      token: id,
      accion: "tools/list",
      resultado: "ok",
    });
    const filas = await bd.select().from(actividadGateway);
    expect(filas).toHaveLength(1);
    expect(filas[0].id).not.toBe(viejo[0].id);
    // La purga explícita también funciona.
    await purgarActividad(bd, Date.now() + (RETENCION_DIAS + 1) * 86_400_000);
    expect(await bd.select().from(actividadGateway)).toHaveLength(0);
  });

  it("si no se puede anotar, NO rompe la llamada y el aviso no lleva datos", async () => {
    const aviso = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(
      registrarActividad(bd, {
        propietario: "no-existe",
        servidor: idServidor,
        token: idServidor,
        accion: "tools/call",
        herramienta: "secreto",
        resultado: "ok",
      }),
    ).resolves.toBeUndefined();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(String(aviso.mock.calls[0][0])).not.toContain("secreto");
  });
});

describe("límite de peticiones por token", () => {
  const post = (token: string) =>
    pasarelaMcp(
      new Request(`${ORIGEN}/mcp/instagram`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      srv,
      "instagram",
    );

  it("el contador abre otra ventana pasado un minuto y avisa solo la primera denegación", () => {
    let t = 1_000;
    const l = new LimitadorGateway(2, () => t);
    expect(l.intentar("a")).toEqual({ permitido: true });
    expect(l.intentar("a")).toEqual({ permitido: true });
    const d1 = l.intentar("a");
    expect(d1).toMatchObject({ permitido: false, primeraVez: true });
    expect(l.intentar("a")).toMatchObject({ permitido: false, primeraVez: false });
    expect(l.intentar("b")).toEqual({ permitido: true }); // otro token, otra cuenta
    t += 60_000;
    expect(l.intentar("a")).toEqual({ permitido: true });
  });

  it("pasada la cuota: 429 con Retry-After, sin llegar al servidor, y UNA sola fila de «limitado»", async () => {
    fijarLimitador(srv, new LimitadorGateway(3));
    const { token } = await tokenDe(idTitular);
    const otro = await tokenDe(idTitular);
    for (let i = 0; i < 3; i++) expect((await post(token)).status).toBe(200);
    upstream.autorizaciones.length = 0;
    for (let i = 0; i < 6; i++) {
      const r = await post(token);
      expect([r.status, (await r.json()).code]).toEqual([429, "rate_limited"]);
      expect(Number(r.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    }
    expect(upstream.autorizaciones).toHaveLength(0); // no se tocó el servidor MCP
    // Otro token no se ve afectado.
    expect((await post(otro.token)).status).toBe(200);
    const limitadas = (await bd.select().from(actividadGateway)).filter(
      (f) => f.resultado === "limitado",
    );
    expect(limitadas).toHaveLength(1);
    expect(limitadas[0].accion).toBe("limitado");
  });
});

// @vitest-environment node
// Connecting and disconnecting servers: what is disconnected is not checked, opens no connections,
// the gateway rejects it and its queue is not touched; on reconnecting it is checked that it responds and everything returns.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaServidor } from "@/datos/http/esquemas";
import {
  actividadGateway,
  auditoria,
  servidoresMcp,
  tokensGateway,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { pasarelaMcp } from "@/servidor/gateway/pasarela";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import { poolDe } from "@/servidor/gateway/traductor";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { AnalizadorSse } from "@/servidor/mcp/sse";
import { McpFalso, TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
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
let mcp: McpFalso;
let upstream: UpstreamSdkFalso;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  mcp = new McpFalso();
  await mcp.iniciar();
  upstream = new UpstreamSdkFalso();
  await upstream.iniciar();
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    urlMcp: upstream.url,
    tokenMcp: TOKEN_MCP_PRUEBA,
    tokenExternoEmitidoEn: new Date(Date.now() - 55 * 86_400_000).toISOString().slice(0, 10),
  }));
});
afterEach(async () => {
  await poolDe(srv).cerrarTodo();
  await upstream.cerrar();
  await mcp.cerrar();
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  return c;
}
const ruta = (sid = idServidor) => ({ params: { sid } });
const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0];
const acciones = async () => (await bd.select().from(auditoria)).map((f) => f.accion);
const comprobaciones = () =>
  mcp.peticiones.filter((p) => p.ruta.endsWith("/admin/manifest")).length;
const esperar = async (condicion: () => boolean, ms = 3000) => {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    if (condicion()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return condicion();
};
/** A "what tools are there?" request to the gateway with a real gateway token. */
async function pedirAlGateway(token: string): Promise<Response> {
  return pasarelaMcp(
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
}
async function crearTokenGateway(): Promise<string> {
  const token = generarToken();
  await bd
    .insert(tokensGateway)
    .values({ propietario: idTitular, nombre: "prueba", huella: huellaDe(token), todos: true });
  return token;
}

describe("desconectar", () => {
  it("el servidor queda desconectado (con fecha y versión nueva), no se borra nada y queda en la auditoría", async () => {
    const c = await entrar();
    const r = await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ id: idServidor, connected: false, version: 2 });
    expect(() => EsquemaServidor.parse(r.cuerpo)).not.toThrow();
    expect(r.cabeceras.get("etag")).toBe('"2"');
    const f = await fila();
    expect(f.conectado).toBe(false);
    expect(f.desconectadoEn).toBeInstanceOf(Date);
    expect(f.tokenAdminCifrado).toBeTruthy(); // the credentials remain (it is only disconnected)
    expect(await acciones()).toContain("servidor.desconectar");
  });

  it("es idempotente: repetirlo no cambia la versión ni duplica la auditoría", async () => {
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    const otra = await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect(otra.cuerpo).toMatchObject({ connected: false, version: 2 });
    expect((await acciones()).filter((a) => a === "servidor.desconectar")).toHaveLength(1);
  });

  it("lo desconectado no se comprueba: ni la lista, ni la comprobación periódica, ni a petición", async () => {
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    await bd.update(servidoresMcp).set({ ultimaComprobacion: null });
    const lista = await c.pedir("GET /servers");
    expect(lista.cuerpo.items[0]).toMatchObject({ connected: false });
    expect(comprobaciones()).toBe(0);
    const comprobar = await c.pedir("POST /servers/:sid/health-check", {}, ruta());
    expect([comprobar.status, comprobar.cuerpo.code]).toEqual([409, "server_disconnected"]);
    expect(comprobaciones()).toBe(0);
  });

  it("su cola de la bandeja y sus herramientas no se tocan (409 server_disconnected); sus datos siguen en el MCP", async () => {
    const job = mcp.anadir();
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    for (const clave of ["GET /servers/:sid/posts", "GET /servers/:sid/tools"] as const) {
      const r = await c.pedir(clave, undefined, ruta());
      expect([r.status, r.cuerpo.code], clave).toEqual([409, "server_disconnected"]);
    }
    const detalle = await c.pedir("GET /servers/:sid/posts/:id", undefined, {
      params: { sid: idServidor, id: job.id },
    });
    expect(detalle.status).toBe(409);
    expect(mcp.jobs).toHaveLength(1); // nothing was deleted on the MCP server
  });

  it("no da avisos de caducidad del token mientras esté desconectado (y vuelven al reconectar)", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /stats")).cuerpo.token_expires_in_days).toBe(5);
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect((await c.pedir("GET /stats")).cuerpo).toMatchObject({
      token_expires_in_days: null,
      token_date_missing: false,
    });
    await c.pedir("POST /servers/:sid/connect", {}, ruta());
    expect((await c.pedir("GET /stats")).cuerpo.token_expires_in_days).toBe(5);
  });

  it("el gateway rechaza al agente (503) sin abrir conexión con el servidor, cierra la que había y anota el intento una vez", async () => {
    const token = await crearTokenGateway();
    const c = await entrar();
    expect((await pedirAlGateway(token)).status).toBe(200);
    expect(poolDe(srv).abiertas).toBe(1);
    const conexionesAntes = upstream.conexiones;
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect(poolDe(srv).abiertas).toBe(0); // the shared connection was closed
    for (let i = 0; i < 3; i++) {
      const r = await pedirAlGateway(token);
      expect(r.status).toBe(503);
      expect((await r.json()).code).toBe("server_disconnected");
    }
    expect(upstream.conexiones).toBe(conexionesAntes); // no new one was opened
    const filas = (await bd.select().from(actividadGateway)).filter(
      (f) => f.codigo === "server_disconnected",
    );
    expect(filas).toHaveLength(1); // an insistent agent does not fill the table
    expect(filas[0]).toMatchObject({ accion: "acceso", resultado: "denegado" });
  });

  it("los tokens de gateway NO se revocan: al reconectar vuelven a servir", async () => {
    const token = await crearTokenGateway();
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect((await pedirAlGateway(token)).status).toBe(503);
    expect((await bd.select().from(tokensGateway))[0].revocadoEn).toBeNull();
    expect((await c.pedir("POST /servers/:sid/connect", {}, ruta())).status).toBe(200);
    expect((await pedirAlGateway(token)).status).toBe(200);
  });
});

describe("conectar", () => {
  it("comprueba que responde y, si es así, lo conecta (versión nueva, sin fecha de desconexión, auditoría)", async () => {
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    const r = await c.pedir("POST /servers/:sid/connect", {}, ruta());
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ connected: true, status: "online", version: 3 });
    const f = await fila();
    expect([f.conectado, f.desconectadoEn, f.ultimoEstado]).toEqual([true, null, "online"]);
    expect(comprobaciones()).toBe(1);
    expect(await acciones()).toContain("servidor.conectar");
  });

  it("si no responde, NO lo conecta: 502 genérico y sigue desconectado", async () => {
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    await mcp.cerrar();
    const r = await c.pedir("POST /servers/:sid/connect", {}, ruta());
    expect([r.status, r.cuerpo.code]).toEqual([502, "upstream_error"]);
    expect(JSON.stringify(r.cuerpo)).not.toContain("127.0.0.1");
    expect((await fila()).conectado).toBe(false);
    expect(await acciones()).not.toContain("servidor.conectar");
    mcp = new McpFalso();
    await mcp.iniciar();
  });

  it("es idempotente: conectar uno ya conectado no hace nada (ni comprueba)", async () => {
    const c = await entrar();
    const r = await c.pedir("POST /servers/:sid/connect", {}, ruta());
    expect(r.cuerpo).toMatchObject({ connected: true, version: 1 });
    expect(comprobaciones()).toBe(0);
    expect(await acciones()).not.toContain("servidor.conectar");
  });
});

describe("tiempo real", () => {
  it("al desconectar se corta la conexión con el MCP sin cerrar la pestaña, y al reconectar se vuelve a abrir y los eventos siguen llegando", async () => {
    const c = await entrar();
    const aborto = new AbortController();
    const r = await c.pedir("GET /events", undefined, { crudo: true, señal: aborto.signal });
    expect(await esperar(() => mcp.conexionesSse() === 1)).toBe(true);

    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect(await esperar(() => mcp.conexionesSse() === 0)).toBe(true);
    await new Promise((res) => setTimeout(res, 150));
    expect(mcp.conexionesSse()).toBe(0); // it does not reopen by itself

    expect((await c.pedir("POST /servers/:sid/connect", {}, ruta())).status).toBe(200);
    expect(await esperar(() => mcp.conexionesSse() === 1)).toBe(true);

    const lector = r.respuesta!.body!.getReader();
    const analizador = new AnalizadorSse();
    const job = mcp.anadir();
    mcp.emitir("job.created", job);
    const dec = new TextDecoder();
    let nombre: string | undefined;
    const limite = Date.now() + 3000;
    while (!nombre && Date.now() < limite) {
      const { value } = await Promise.race([
        lector.read(),
        new Promise<{ value: undefined }>((res) =>
          setTimeout(() => res({ value: undefined }), 300),
        ),
      ]);
      if (value)
        for (const ev of analizador.empujar(dec.decode(value, { stream: true })))
          nombre ??= ev.nombre;
    }
    expect(nombre).toBe("job.created");
    aborto.abort();
  });

  it("quien se suscribe con el servidor ya desconectado no abre conexión, y al conectarlo se abre", async () => {
    const c = await entrar();
    await c.pedir("POST /servers/:sid/disconnect", {}, ruta());
    const aborto = new AbortController();
    await c.pedir("GET /events", undefined, { crudo: true, señal: aborto.signal });
    await new Promise((res) => setTimeout(res, 150));
    expect(mcp.conexionesSse()).toBe(0);
    await c.pedir("POST /servers/:sid/connect", {}, ruta());
    expect(await esperar(() => mcp.conexionesSse() === 1)).toBe(true);
    aborto.abort();
  });
});

describe("autorización", () => {
  it("el servidor de otra persona da 404; sin 2FA el titular recibe 403; sin CSRF, rechazado; sin sesión, 401", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const { id: ajeno } = await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Ajeno",
      slug: "ajeno",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    for (const clave of ["POST /servers/:sid/disconnect", "POST /servers/:sid/connect"] as const) {
      const sin2fa = await c.pedir(clave, {}, ruta());
      expect([sin2fa.status, sin2fa.cuerpo.code], clave).toEqual([403, "two_factor_missing"]);
    }
    await activarDosFactoresDelTitular(bd);
    for (const clave of ["POST /servers/:sid/disconnect", "POST /servers/:sid/connect"] as const) {
      const ajena = await c.pedir(clave, {}, ruta(ajeno));
      expect([ajena.status, ajena.cuerpo.code], clave).toEqual([404, "not_found"]);
      const sinCsrf = await c.pedir(clave, {}, { ...ruta(), sinCsrf: true });
      expect(sinCsrf.status, clave).toBe(403);
      const anonimo = await new ClientePrueba(srv).pedir(clave, {}, { ...ruta(), sinCsrf: true });
      expect(anonimo.status, clave).toBeGreaterThanOrEqual(401);
    }
    expect((await fila()).conectado).toBe(true);
  });
});

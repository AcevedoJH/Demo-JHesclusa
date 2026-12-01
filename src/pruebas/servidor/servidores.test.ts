// @vitest-environment node
// Gestión de servidores MCP (BE-5, paso 5.1): estado guardado, detalle y edición con control de versión.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaServidor, aServidor } from "@/datos/http/esquemas";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { CATEGORIAS } from "@/servidor/http/manejadoresServidores";
import { VALIDEZ_ESTADO_MS } from "@/servidor/mcp/salud";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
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
let mcp: McpFalso;
let idServidor: string;
let idTitular: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpFalso();
  await mcp.iniciar();
  idTitular = (await bd.select().from(user))[0].id;
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

async function entrar(con2fa = true): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  if (con2fa) await activarDosFactoresDelTitular(bd);
  return c;
}
const ruta = (sid = idServidor) => ({ params: { sid } });
const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0];
/** Cuántas peticiones al manifiesto ha recibido el MCP falso (cada comprobación de salud es una). */
const comprobaciones = () =>
  mcp.peticiones.filter((p) => p.ruta.endsWith("/admin/manifest")).length;

describe("estado guardado de los servidores", () => {
  it("la primera vez se comprueba el servidor y se guarda; después no se vuelve a preguntar al MCP en cada petición", async () => {
    const c = await entrar();
    expect((await fila()).ultimaComprobacion).toBeNull();
    const a = await c.pedir("GET /servers");
    expect(a.cuerpo.items[0]).toMatchObject({
      status: "online",
      connected: true,
      category: "social",
    });
    expect(comprobaciones()).toBe(1);
    const guardada = await fila();
    expect(guardada.ultimoEstado).toBe("online");
    expect(guardada.versionServidor).toBeTruthy();
    for (let i = 0; i < 5; i++) await c.pedir("GET /servers");
    await c.pedir("GET /servers/:sid", undefined, ruta());
    expect(comprobaciones()).toBe(1); // todo salió de la base de datos
  });

  it("cuando el estado guardado es viejo (más de 5 min) se vuelve a comprobar, y si no responde queda «sin conexión»", async () => {
    const c = await entrar();
    await c.pedir("GET /servers");
    expect(VALIDEZ_ESTADO_MS).toBe(5 * 60_000);
    await bd.update(servidoresMcp).set({ ultimaComprobacion: new Date(Date.now() - 6 * 60_000) });
    await mcp.cerrar();
    const r = await c.pedir("GET /servers/:sid", undefined, ruta());
    expect(r.cuerpo.status).toBe("offline");
    expect((await fila()).ultimoEstado).toBe("offline");
    mcp = new McpFalso();
    await mcp.iniciar();
  });

  it("un servidor DESCONECTADO por la persona no se comprueba nunca", async () => {
    const c = await entrar();
    await bd.update(servidoresMcp).set({ conectado: false, desconectadoEn: new Date() });
    const r = await c.pedir("GET /servers");
    expect(r.cuerpo.items[0]).toMatchObject({ connected: false });
    expect(comprobaciones()).toBe(0);
  });

  it("cumple el contrato que valida el navegador y la lista sale ordenada por nombre", async () => {
    await registrarServidorCola(bd, srv.boveda, {
      propietario: idTitular,
      nombre: "Antes que todos",
      slug: "antes",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const r = await (await entrar()).pedir("GET /servers");
    for (const s of r.cuerpo.items) expect(() => EsquemaServidor.parse(s)).not.toThrow();
    expect(r.cuerpo.items.map((s: { name: string }) => s.name)).toEqual([
      "Antes que todos",
      "Instagram RecuperaFit",
    ]);
    const traducido = aServidor(EsquemaServidor.parse(r.cuerpo.items[1]));
    expect(traducido).toMatchObject({ categoria: "social", conectado: true, version: 1 });
    // Nunca direcciones internas ni tokens.
    expect(JSON.stringify(r.cuerpo)).not.toContain(mcp.url);
    expect(JSON.stringify(r.cuerpo)).not.toContain(TOKEN_ADMIN_PRUEBA);
  });
});

describe("detalle", () => {
  it("devuelve el servidor con su versión en el ETag; el de otra persona o un id raro dan 404", async () => {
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
    const c = await entrar();
    const r = await c.pedir("GET /servers/:sid", undefined, ruta());
    expect([r.status, r.cuerpo.slug, r.cabeceras.get("etag")]).toEqual([200, "instagram", '"1"']);
    for (const sid of [ajeno, "no-es-un-id", "x' OR 1=1"]) {
      const e = await c.pedir("GET /servers/:sid", undefined, ruta(sid));
      expect([e.status, e.cuerpo.code], sid).toEqual([404, "not_found"]);
    }
  });

  it("sin sesión da 401", async () => {
    const r = await new ClientePrueba(srv).pedir("GET /servers/:sid", undefined, ruta());
    expect(r.status).toBe(401);
  });
});

describe("editar nombre y categoría", () => {
  it("cambia el nombre y la categoría, sube la versión y lo deja en la auditoría sin valores", async () => {
    const c = await entrar();
    const r = await c.pedir(
      "PATCH /servers/:sid",
      { name: "  Mi Instagram  ", category: "otros" },
      { ...ruta(), version: 1 },
    );
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ name: "Mi Instagram", category: "otros", version: 2 });
    expect(r.cabeceras.get("etag")).toBe('"2"');
    expect(await fila()).toMatchObject({ nombre: "Mi Instagram", categoria: "otros", version: 2 });
    const reg = (await bd.select().from(auditoria)).find((f) => f.accion === "servidor.editar");
    expect(reg).toBeDefined();
    expect(JSON.stringify(reg?.detalles)).toContain("name");
    expect(JSON.stringify(reg?.detalles)).not.toContain("Mi Instagram");
  });

  it("una versión vieja da 412 con la versión actual y no cambia nada (dos pestañas a la vez)", async () => {
    const c = await entrar();
    await c.pedir("PATCH /servers/:sid", { name: "Primero" }, { ...ruta(), version: 1 });
    const r = await c.pedir("PATCH /servers/:sid", { name: "Segundo" }, { ...ruta(), version: 1 });
    expect([r.status, r.cuerpo.code, r.cuerpo.current_version]).toEqual([
      412,
      "version_conflict",
      2,
    ]);
    expect((await fila()).nombre).toBe("Primero");
  });

  it("exige If-Match, valida los datos y no deja cambiar campos que no existen (slug, direcciones, tokens)", async () => {
    const c = await entrar();
    const sin = await c.pedir("PATCH /servers/:sid", { name: "X" }, ruta());
    expect([sin.status, sin.cuerpo.code]).toEqual([422, "validation_failed"]);
    for (const cuerpo of [
      {},
      { name: "" },
      { name: "x".repeat(61) },
      { category: "inventada" },
      { slug: "otro" },
      { url_admin: "http://evil" },
      { token: "x" },
      { name: "Bien", extra: 1 },
    ]) {
      const r = await c.pedir("PATCH /servers/:sid", cuerpo, { ...ruta(), version: 1 });
      expect([r.status, r.cuerpo.code], JSON.stringify(cuerpo)).toEqual([422, "validation_failed"]);
    }
    expect(await fila()).toMatchObject({
      nombre: "Instagram RecuperaFit",
      slug: "instagram",
      version: 1,
    });
  });

  it("todas las categorías de la lista cerrada se aceptan", async () => {
    const c = await entrar();
    let v = 1;
    for (const categoria of CATEGORIAS) {
      const r = await c.pedir(
        "PATCH /servers/:sid",
        { category: categoria },
        { ...ruta(), version: v },
      );
      expect([r.status, r.cuerpo.category]).toEqual([200, categoria]);
      v += 1;
    }
  });

  it("solo el dueño: el servidor de otra persona da 404; sin 2FA (titular) da 403; sin CSRF, rechazado", async () => {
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
    // Primero sin 2FA (el titular debe tenerlo para cambiar nada)...
    const c = await entrar(false);
    const sin2fa = await c.pedir("PATCH /servers/:sid", { name: "X" }, { ...ruta(), version: 1 });
    expect([sin2fa.status, sin2fa.cuerpo.code]).toEqual([403, "two_factor_missing"]);
    // ...y con 2FA, en la misma sesión.
    await activarDosFactoresDelTitular(bd);
    const a = await c.pedir(
      "PATCH /servers/:sid",
      { name: "Robado" },
      { ...ruta(ajeno), version: 1 },
    );
    expect([a.status, a.cuerpo.code]).toEqual([404, "not_found"]);
    const sinCsrf = await c.pedir(
      "PATCH /servers/:sid",
      { name: "X" },
      { ...ruta(), version: 1, sinCsrf: true },
    );
    expect(sinCsrf.status).toBe(403);
    expect((await fila()).nombre).toBe("Instagram RecuperaFit");
  });
});

describe("GET /servers/:sid/queue-summary (pestaña «Bandeja»)", () => {
  it("da los contadores de la cola de ESTE servidor y la próxima publicación", async () => {
    mcp.anadir();
    mcp.anadir();
    mcp.anadir({ status: "pending" });
    mcp.anadir({ status: "published" });
    mcp.anadir({ status: "rejected" });
    const r = await (await entrar()).pedir("GET /servers/:sid/queue-summary", undefined, ruta());
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({
      pending_approval: 2,
      queued: 1,
      published: 1,
      rejected: 1,
      failed: 0,
      trashed: 0,
      next_publish_at: null,
    });
  });

  it("un servidor desconectado da 409; uno sin cola, 404; si no responde, 502 genérico; el ajeno, 404", async () => {
    const c = await entrar();
    await bd.update(user).set({ rol: "owner" }).where(eq(user.id, idTitular));
    await mcp.cerrar();
    const caido = await c.pedir("GET /servers/:sid/queue-summary", undefined, ruta());
    expect([caido.status, caido.cuerpo.code]).toEqual([502, "upstream_error"]);
    expect(JSON.stringify(caido.cuerpo)).not.toContain("127.0.0.1");
    mcp = new McpFalso();
    await mcp.iniciar();
    await bd.update(servidoresMcp).set({ conectado: false });
    const off = await c.pedir("GET /servers/:sid/queue-summary", undefined, ruta());
    expect([off.status, off.cuerpo.code]).toEqual([409, "server_disconnected"]);
    await bd.update(servidoresMcp).set({ conectado: true, tipo: "generic" });
    expect((await c.pedir("GET /servers/:sid/queue-summary", undefined, ruta())).status).toBe(404);
    expect(
      (await c.pedir("GET /servers/:sid/queue-summary", undefined, ruta("no-es-un-id"))).status,
    ).toBe(404);
  });
});

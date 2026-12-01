// @vitest-environment node
// Eliminar servidores (BE-5, paso 5.5; ADR-031): irreversible, con el nombre escrito; revoca solo los tokens de
// alcance único; conserva la auditoría y la actividad; no toca nada del servidor MCP.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
let idOtro: string;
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
  }));
  ({ id: idOtro } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Otro servidor",
    slug: "otro",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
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
const existe = async (id = idServidor) =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, id))).length === 1;
const acciones = async () => (await bd.select().from(auditoria)).map((f) => f.accion);

/** Un token de gateway con el alcance indicado; devuelve su valor y su id. */
async function crearToken(nombre: string, alcance: "todos" | string[], revocado = false) {
  const valor = generarToken();
  const [fila] = await bd
    .insert(tokensGateway)
    .values({
      propietario: idTitular,
      nombre,
      huella: huellaDe(valor),
      todos: alcance === "todos",
      servidores: alcance === "todos" ? [] : alcance,
      ...(revocado ? { revocadoEn: new Date() } : {}),
    })
    .returning();
  return { valor, id: fila!.id };
}
const tokenFila = async (id: string) =>
  (await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id)))[0]!;
async function pedirAlGateway(token: string, slug = "instagram"): Promise<Response> {
  return pasarelaMcp(
    new Request(`${ORIGEN}/mcp/${slug}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
    srv,
    slug,
  );
}

describe("impacto de eliminar (la primera ventana de confirmación)", () => {
  it("dice cuántas publicaciones había pendientes y en cola y qué tokens se revocarían o recortarían", async () => {
    mcp.anadir();
    mcp.anadir();
    mcp.anadir({ status: "pending" });
    mcp.anadir({ status: "published" });
    const solo = await crearToken("solo este", [idServidor]);
    const varios = await crearToken("este y otro", [idServidor, idOtro]);
    await crearToken("todos", "todos");
    await crearToken("solo el otro", [idOtro]);
    await crearToken("ya revocado", [idServidor], true);
    const r = await (await entrar()).pedir("GET /servers/:sid/deletion-impact", undefined, ruta());
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({
      pending_approval: 2,
      queued: 1,
      tokens_revoked: [{ id: solo.id, name: "solo este" }],
      tokens_trimmed: [{ id: varios.id, name: "este y otro" }],
    });
  });

  it("si el servidor no responde, las cifras salen como «no se sabe» (null) y lo demás se calcula igual", async () => {
    await crearToken("solo este", [idServidor]);
    await mcp.cerrar();
    const r = await (await entrar()).pedir("GET /servers/:sid/deletion-impact", undefined, ruta());
    expect(r.cuerpo).toMatchObject({ pending_approval: null, queued: null });
    expect(r.cuerpo.tokens_revoked).toHaveLength(1);
    mcp = new McpFalso();
    await mcp.iniciar();
  });

  it("solo el dueño: el de otra persona da 404; sin sesión, 401", async () => {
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
    expect(
      (await c.pedir("GET /servers/:sid/deletion-impact", undefined, ruta(ajeno))).status,
    ).toBe(404);
    expect(
      (await new ClientePrueba(srv).pedir("GET /servers/:sid/deletion-impact", undefined, ruta()))
        .status,
    ).toBe(401);
  });
});

describe("DELETE /servers/:sid", () => {
  it("sin el nombre exacto no se borra nada (422); con el nombre (sin importar espacios alrededor) se borra", async () => {
    const c = await entrar();
    for (const mal of ["instagram", "Instagram Recuperafit", "Otro servidor", " "]) {
      const r = await c.pedir("DELETE /servers/:sid", { confirm_name: mal }, ruta());
      expect(r.status, mal).toBe(422);
    }
    const sinCuerpo = await c.pedir("DELETE /servers/:sid", {}, ruta());
    expect(sinCuerpo.status).toBe(422);
    expect(await existe()).toBe(true);
    const ok = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "  Instagram RecuperaFit " },
      ruta(),
    );
    expect([ok.status, ok.cuerpo.deleted]).toEqual([200, true]);
    expect(await existe()).toBe(false);
  });

  it("se borran la conexión y las credenciales cifradas; el otro servidor de la persona sigue", async () => {
    const c = await entrar();
    await c.pedir("DELETE /servers/:sid", { confirm_name: "Instagram RecuperaFit" }, ruta());
    const restantes = await bd.select().from(servidoresMcp);
    expect(restantes.map((f) => f.id)).toEqual([idOtro]);
    const lista = await c.pedir("GET /servers");
    expect(lista.cuerpo.items.map((s: { slug: string }) => s.slug)).toEqual(["otro"]);
    expect((await c.pedir("GET /servers/:sid", undefined, ruta())).status).toBe(404);
  });

  it("revoca SOLO los tokens de alcance único; a los de varios servidores les quita este; los de «todos» siguen", async () => {
    const solo = await crearToken("solo este", [idServidor]);
    const varios = await crearToken("este y otro", [idServidor, idOtro]);
    const todos = await crearToken("todos", "todos");
    const delOtro = await crearToken("solo el otro", [idOtro]);
    const c = await entrar();
    const r = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Instagram RecuperaFit" },
      ruta(),
    );
    expect(r.cuerpo).toEqual({ deleted: true, tokens_revoked: 1, tokens_trimmed: 1 });
    expect((await tokenFila(solo.id)).revocadoEn).not.toBeNull();
    expect(await tokenFila(varios.id)).toMatchObject({ revocadoEn: null, servidores: [idOtro] });
    expect(await tokenFila(todos.id)).toMatchObject({ revocadoEn: null, todos: true });
    expect((await tokenFila(delOtro.id)).revocadoEn).toBeNull();
    // El token revocado ya no abre nada (misma respuesta que uno inexistente).
    expect((await pedirAlGateway(solo.valor)).status).toBe(401);
  });

  it("conserva la auditoría (y la actividad) y deja constancia de la eliminación, sin secretos", async () => {
    const c = await entrar();
    await c.pedir("PATCH /servers/:sid", { name: "Antes" }, { ...ruta(), version: 1 });
    const token = await crearToken("t", "todos");
    await bd.insert(actividadGateway).values({
      propietario: idTitular,
      servidor: idServidor,
      token: token.id,
      accion: "tools/list",
      resultado: "ok",
    });
    await c.pedir("DELETE /servers/:sid", { confirm_name: "Antes" }, ruta());
    const todas = await bd.select().from(auditoria);
    expect(todas.filter((f) => f.servidor === idServidor).map((f) => f.accion)).toEqual(
      expect.arrayContaining(["servidor.editar", "servidor.eliminar"]),
    );
    const eliminar = todas.find((f) => f.accion === "servidor.eliminar")!;
    expect(eliminar.detalles).toEqual({
      slug: "instagram",
      tokens_revocados: 0,
      tokens_recortados: 0,
    });
    expect(JSON.stringify(todas)).not.toContain(TOKEN_ADMIN_PRUEBA);
    expect(JSON.stringify(todas)).not.toContain(TOKEN_MCP_PRUEBA);
    expect(
      (await bd.select().from(actividadGateway)).filter((f) => f.servidor === idServidor),
    ).toHaveLength(1);
  });

  it("no toca nada del servidor MCP (sus publicaciones siguen allí) y cierra las conexiones con él", async () => {
    const job = mcp.anadir();
    const token = await crearToken("t", "todos");
    expect((await pedirAlGateway(token.valor)).status).toBe(200);
    expect(poolDe(srv).abiertas).toBe(1);
    const peticionesAntes = mcp.peticiones.length;
    const c = await entrar();
    await c.pedir("DELETE /servers/:sid", { confirm_name: "Instagram RecuperaFit" }, ruta());
    expect(mcp.jobs.map((j) => j.id)).toEqual([job.id]);
    expect(mcp.peticiones.slice(peticionesAntes).filter((p) => p.metodo !== "GET")).toEqual([]);
    expect(poolDe(srv).abiertas).toBe(0);
    // El slug ya no existe para el agente.
    expect((await pedirAlGateway(token.valor)).status).toBe(404);
  });

  it("solo el dueño: el de otra persona da 404 y no se borra; sin 2FA el titular recibe 403; sin CSRF, rechazado", async () => {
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
    const sin2fa = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Instagram RecuperaFit" },
      ruta(),
    );
    expect([sin2fa.status, sin2fa.cuerpo.code]).toEqual([403, "two_factor_missing"]);
    await activarDosFactoresDelTitular(bd);
    const ajena = await c.pedir("DELETE /servers/:sid", { confirm_name: "Ajeno" }, ruta(ajeno));
    expect([ajena.status, ajena.cuerpo.code]).toEqual([404, "not_found"]);
    const sinCsrf = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Instagram RecuperaFit" },
      { ...ruta(), sinCsrf: true },
    );
    expect(sinCsrf.status).toBe(403);
    expect(await existe(ajeno)).toBe(true);
    expect(await existe()).toBe(true);
    expect(await acciones()).not.toContain("servidor.eliminar");
  });

  it("no se puede eliminar dos veces: la segunda da 404", async () => {
    const c = await entrar();
    await c.pedir("DELETE /servers/:sid", { confirm_name: "Instagram RecuperaFit" }, ruta());
    const otra = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Instagram RecuperaFit" },
      ruta(),
    );
    expect(otra.status).toBe(404);
  });
});

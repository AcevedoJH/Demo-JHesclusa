// @vitest-environment node
// F6 · 6.5a: las rutas de la bandeja (`/servers/:sid/posts…`) sirven también a un servidor MULTIUSO (Instagram,
// webhook y correo, cada uno con su vista) con If-Match, sin filtrar secretos y sin lo que el MCP aún no tiene.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { servidoresMcp, session } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpMultiusoFalso;
let c: ClientePrueba;
let sid: string;
let perfil: string;
const T = "2026-12-09T10:00:00.000Z";
const J_IG = "11111111-1111-4111-8111-111111111111";
const J_WH = "22222222-2222-4222-8222-222222222222";
const J_EM = "33333333-3333-4333-8333-333333333333";

const comun = (id: string, module: string) => ({
  id,
  module,
  status: "pending_approval",
  version: 1,
  created_at: T,
  updated_at: T,
  approved_at: null,
  published_at: null,
  reason_code: null,
  reason: null,
  result: null,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpMultiusoFalso();
  mcp.perfilesUnicos = true;
  await mcp.iniciar();
  await registrarServicioMcp(bd, srv.boveda, {
    slug: SLUG_MULTIUSO,
    urlAdmin: mcp.url,
    urlMcp: "http://multipurpose-mcp:3000",
    secretoMaestro: MAESTRO_PRUEBA,
  });
  c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  sid = (
    await c.pedir("POST /catalog/:id/activate", { name: "Multi" }, { params: { id: "multiuso" } })
  ).cuerpo.id as string;
  const [fila] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid));
  perfil = fila!.perfilMcp!;
  mcp.trabajos.set(perfil, [
    {
      ...comun(J_IG, "instagram"),
      media_type: "IMAGE",
      media_url: "https://cdn.ejemplo.com/a.jpg",
      caption: "Hola",
      alt_text: null,
      share_to_feed: null,
      publish_at: "2026-12-10T10:00:00.000Z",
      media_check: null,
    },
    { ...comun(J_WH, "webhook"), event: "pedido", payload: { n: 1 } },
    {
      ...comun(J_EM, "email"),
      to: ["ana@ejemplo.com"],
      subject: "Hola",
      text: "Texto del correo",
      recipients_count: 1,
      content_erased: false,
    },
  ]);
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

const p = (id?: string): { params: Record<string, string> } => ({
  params: id ? { sid, id } : { sid },
});
type Item = Record<string, unknown> & { id: string; module: string };
const listar = (consulta?: Record<string, string>) =>
  c.pedir("GET /servers/:sid/posts", undefined, { ...p(), ...(consulta ? { consulta } : {}) });

describe("GET /servers/:sid/posts de un servidor multiuso", () => {
  it("junta los tres módulos, cada uno con su vista, y añade el servidor de origen", async () => {
    const r = await listar();
    expect(r.status).toBe(200);
    const items = r.cuerpo.items as Item[];
    expect(items.map((i) => i.module).sort()).toEqual(["email", "instagram", "webhook"]);
    expect(items.every((i) => i.server_id === sid && i.server_name === "Multi")).toBe(true);
  });

  it("Instagram sale con la forma de siempre (request anidado) y el resto con la suya", async () => {
    const items = (await listar()).cuerpo.items as Item[];
    const ig = items.find((i) => i.module === "instagram")!;
    expect(ig).toMatchObject({
      request: { media_type: "IMAGE", media_url: "https://cdn.ejemplo.com/a.jpg", caption: "Hola" },
      status: "pending_approval",
      created_by: "agent",
    });
    expect(items.find((i) => i.module === "webhook")).toMatchObject({
      event: "pedido",
      payload: { n: 1 },
    });
    expect(items.find((i) => i.module === "email")).toMatchObject({
      to: ["ana@ejemplo.com"],
      content_erased: false,
    });
  });

  it("filtra por estado, la papelera está siempre vacía y un estado raro da 422", async () => {
    expect(((await listar({ status: "published" })).cuerpo.items as Item[]).length).toBe(0);
    expect(((await listar({ trashed: "true" })).cuerpo.items as Item[]).length).toBe(0);
    expect((await listar({ status: "otro" })).status).toBe(422);
  });

  it("una vista con un campo mal formado no llega al navegador (502)", async () => {
    mcp.trabajos.set(perfil, [{ ...comun(J_WH, "webhook"), version: "uno" }]);
    expect((await listar()).status).toBe(502);
  });

  it("exige sesión y que el servidor sea propio", async () => {
    expect(
      (await new ClientePrueba(srv).pedir("GET /servers/:sid/posts", undefined, p())).status,
    ).toBe(401);
    expect(
      (
        await c.pedir("GET /servers/:sid/posts", undefined, {
          params: { sid: crypto.randomUUID() },
        })
      ).status,
    ).toBe(404);
  });
});

describe("aprobar, rechazar y editar", () => {
  const accion = (ruta: "approve" | "reject" | "get", id: string, cuerpo?: unknown, version = 1) =>
    ruta === "get"
      ? c.pedir("GET /servers/:sid/posts/:id", undefined, p(id))
      : c.pedir(
          ruta === "approve"
            ? "POST /servers/:sid/posts/:id/approve"
            : "POST /servers/:sid/posts/:id/reject",
          cuerpo,
          { ...p(id), version },
        );

  it("aprobar con la versión correcta la pasa a «en cola» y devuelve el ETag nuevo", async () => {
    const r = await accion("approve", J_WH, {});
    expect([r.status, r.cuerpo.status, r.cuerpo.version]).toEqual([200, "pending", 2]);
    expect(r.cabeceras.get("etag")).toBe('"2"');
  });

  it("con una versión vieja da 412 y dice la actual", async () => {
    const r = await accion("approve", J_WH, {}, 7);
    expect([r.status, r.cuerpo.code, r.cuerpo.current_version]).toEqual([
      412,
      "version_conflict",
      1,
    ]);
  });

  it("rechazar un correo borra su contenido y el panel lo dice", async () => {
    const r = await accion("reject", J_EM, { reason: "no es para esa persona" });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({
      status: "rejected",
      content_erased: true,
      to: null,
      text: null,
    });
    const otra = await accion("get", J_EM);
    expect(otra.cuerpo).toMatchObject({ content_erased: true });
  });

  it("un rechazo de Instagram deja el motivo en `rejection_reason`", async () => {
    const r = await accion("reject", J_IG, { reason: "otra foto" });
    expect(r.cuerpo.rejection_reason).toContain("otra foto");
  });

  it("un webhook no se edita (409 not_editable); Instagram sí", async () => {
    const mal = await c.pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "x" },
      { ...p(J_WH), version: 1 },
    );
    expect([mal.status, mal.cuerpo.code]).toEqual([409, "not_editable"]);
    const bien = await c.pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "Nuevo" },
      { ...p(J_IG), version: 1 },
    );
    expect(bien.status).toBe(200);
    expect((bien.cuerpo.request as { caption: string }).caption).toBe("Nuevo");
  });

  it("lo que el MCP multiuso aún no tiene da 501, no un error raro", async () => {
    for (const ruta of [
      "POST /servers/:sid/posts/:id/unapprove",
      "POST /servers/:sid/posts/:id/reopen",
      "POST /servers/:sid/posts/:id/trash",
    ] as const) {
      expect((await c.pedir(ruta, {}, { ...p(J_WH), version: 1 })).status).toBe(501);
    }
    expect((await c.pedir("POST /servers/:sid/trash/empty", {}, p())).status).toBe(501);
    expect((await accion("approve", J_WH, { publish_now: true })).status).toBe(501);
  });

  it("deja rastro en la auditoría sin el contenido ni el motivo", async () => {
    await accion("reject", J_EM, { reason: "MOTIVO-PRIVADO-123" });
    const texto = JSON.stringify(await bd.execute(sql`SELECT accion, detalles FROM auditoria`));
    expect(texto).toContain("publicacion.rechazar");
    expect(texto).not.toContain("MOTIVO-PRIVADO-123");
    expect(texto).not.toContain("Texto del correo");
  });

  it("el servidor de otra persona da 404", async () => {
    const abierta = crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      permitirAltas: true,
    });
    const beto = (
      await abierta.api.signUpEmail({
        body: { email: "beto@ejemplo.com", password: CLAVE_PRUEBA, name: "Beto" },
      })
    ).user.id;
    await bd.delete(session).where(eq(session.userId, beto));
    const cb = new ClientePrueba(srv);
    await cb.pedir("POST /auth/login", { email: "beto@ejemplo.com", password: CLAVE_PRUEBA });
    expect((await cb.pedir("GET /servers/:sid/posts", undefined, p())).status).toBe(404);
    expect(
      (await cb.pedir("POST /servers/:sid/posts/:id/approve", {}, { ...p(J_WH), version: 1 }))
        .status,
    ).toBe(404);
  });

  it("si el MCP no contesta: 502 sin detalles", async () => {
    await mcp.cerrar();
    expect((await listar()).status).toBe(502);
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
  });
});

describe("GET /servers/:sid/queue-summary de un servidor multiuso (6.5c)", () => {
  it("cuenta las propuestas por estado, sin papelera ni próxima fecha", async () => {
    const r = await c.pedir("GET /servers/:sid/queue-summary", undefined, p());
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({
      pending_approval: 3,
      queued: 0,
      published: 0,
      rejected: 0,
      failed: 0,
      trashed: 0,
      next_publish_at: null,
    });
  });
});

// @vitest-environment node
// Modules of a multipurpose server (`/servers/:sid/modules`). The panel is a channel: SECRETS do not come back.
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
const SECRETO = "SECRETO-DE-TELEGRAM-123";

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
  const alta = await c.pedir(
    "POST /catalog/:id/activate",
    { name: "Mi servidor" },
    { params: { id: "multiuso" } },
  );
  sid = alta.cuerpo.id as string;
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

const p = (mid?: string): { params: Record<string, string> } => ({
  params: mid ? { sid, mid } : { sid },
});
const listar = (lang?: string) =>
  c.pedir("GET /servers/:sid/modules", undefined, {
    ...p(),
    ...(lang ? { consulta: { lang } } : {}),
  });
const guardar = (cuerpo: unknown, mid = "notify") =>
  c.pedir("PUT /servers/:sid/modules/:mid", cuerpo, p(mid));
type Modulo = {
  id: string;
  enabled: boolean;
  fields: { name: string; secret: boolean; stored?: boolean; value?: unknown }[];
};

describe("GET /servers/:sid/modules", () => {
  it("devuelve el catálogo con el esquema de campos; un secreto solo dice si está guardado", async () => {
    const r = await listar();
    expect(r.status).toBe(200);
    const [m] = r.cuerpo.modules as Modulo[];
    expect(m).toMatchObject({ id: "notify", enabled: false });
    expect(m!.fields[0]).toMatchObject({ name: "telegram_token", secret: true, stored: false });
    expect(m!.fields[0]).not.toHaveProperty("value");
  });

  it("exige sesión y un servidor propio de tipo multiuso (si no, 404)", async () => {
    expect(
      (await new ClientePrueba(srv).pedir("GET /servers/:sid/modules", undefined, p())).status,
    ).toBe(401);
    expect(
      (
        await c.pedir("GET /servers/:sid/modules", undefined, {
          params: { sid: crypto.randomUUID() },
        })
      ).status,
    ).toBe(404);
    await bd.update(servidoresMcp).set({ tipo: "approval-queue" }).where(eq(servidoresMcp.id, sid));
    expect((await listar()).status).toBe(404);
  });

  it("un servidor desconectado da 409 y no se pregunta al MCP", async () => {
    await bd.update(servidoresMcp).set({ conectado: false }).where(eq(servidoresMcp.id, sid));
    const antes = mcp.peticiones.length;
    expect((await listar()).status).toBe(409);
    expect(mcp.peticiones.length).toBe(antes);
  });

  it("reenvía el idioma elegido al MCP", async () => {
    const [m] = (await listar("en")).cuerpo.modules as { name: string }[];
    expect(m!.name).toBe("Mobile notifications");
  });
});

const accion = (cuerpo: unknown, mid = "notify", aid = "detect_telegram_chat") =>
  c.pedir("POST /servers/:sid/modules/:mid/actions/:aid", cuerpo, {
    params: { sid, mid, aid },
  });

describe("ayuda de un campo («Detectar mi chat»)", () => {
  it("devuelve el resultado con el token escrito ahora; NO guarda nada y no deja el valor en la auditoría", async () => {
    const r = await accion({ fields: { telegram_token: SECRETO } });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({ result: { chat_id: "123456789", name: "Javier" } });
    expect(JSON.stringify(r.cuerpo)).not.toContain(SECRETO);
    // It did not activate the module.
    const [m] = (await listar()).cuerpo.modules as Modulo[];
    expect(m!.enabled).toBe(false);
    const texto = JSON.stringify(await bd.execute(sql`SELECT accion, detalles FROM auditoria`));
    expect(texto).toContain("servidor.modulo_accion");
    expect(texto).toContain("detect_telegram_chat");
    expect(texto).not.toContain(SECRETO);
  });

  it("los motivos del MCP llegan como 422 con campo y código (nunca el valor)", async () => {
    for (const [token, campo, motivo] of [
      ["invalido", "telegram_token", "telegram_auth"],
      ["sinmensajes", "chat_id", "no_messages"],
    ] as const) {
      const r = await accion({ fields: { telegram_token: token } });
      expect(r.status).toBe(422);
      expect(r.cuerpo.code).toBe("validation_failed");
      expect(r.cuerpo.errors).toEqual([{ field: campo, code: motivo }]);
    }
    const sin = await accion({ fields: {} });
    expect(sin.cuerpo.errors).toEqual([{ field: "telegram_token", code: "required" }]);
  });

  it("exige sesión, un servidor propio y un nombre de módulo/acción razonable; rechaza cuerpos raros", async () => {
    expect(
      (
        await new ClientePrueba(srv).pedir(
          "POST /servers/:sid/modules/:mid/actions/:aid",
          { fields: {} },
          { params: { sid, mid: "notify", aid: "detect_telegram_chat" } },
        )
      ).status,
    ).toBe(401);
    expect((await accion({ fields: {} }, "../etc")).status).toBe(404);
    expect((await accion({ fields: {} }, "notify", "../x")).status).toBe(404);
    expect((await accion({ otro: 1 })).status).toBe(422);
    await bd.update(servidoresMcp).set({ conectado: false }).where(eq(servidoresMcp.id, sid));
    expect((await accion({ fields: {} })).status).toBe(409);
  });
});

describe("PUT y DELETE de un módulo", () => {
  it("activa el módulo; el secreto NO vuelve ni en la respuesta ni al volver a listar", async () => {
    const r = await guardar({ fields: { telegram_token: SECRETO } });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.cuerpo)).not.toContain(SECRETO);
    const m = r.cuerpo as unknown as Modulo;
    expect(m).toMatchObject({ id: "notify", enabled: true });
    expect(m.fields[0]).toMatchObject({ secret: true, stored: true });
    const otra = await listar();
    expect(JSON.stringify(otra.cuerpo)).not.toContain(SECRETO);
    expect(((otra.cuerpo.modules as Modulo[])[0]!.fields[0] as { stored: boolean }).stored).toBe(
      true,
    );
  });

  it("la auditoría guarda los NOMBRES de los campos, nunca sus valores", async () => {
    await guardar({ fields: { telegram_token: SECRETO } });
    const texto = JSON.stringify(await bd.execute(sql`SELECT accion, detalles FROM auditoria`));
    expect(texto).toContain("servidor.modulo_guardar");
    expect(texto).toContain("telegram_token");
    expect(texto).not.toContain(SECRETO);
  });

  it("un servidor «otros» pasa a la categoría de su primer módulo", async () => {
    expect((await c.pedir("GET /servers/:sid", undefined, p())).cuerpo.category).toBe("otros");
    await guardar({ fields: { telegram_token: SECRETO } });
    expect((await c.pedir("GET /servers/:sid", undefined, p())).cuerpo.category).toBe("mensajeria");
  });

  it("un valor no válido da 422 con el campo y el motivo, nunca el valor", async () => {
    const r = await guardar({ fields: { telegram_token: "invalido" } });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.cuerpo)).toContain("telegram_token");
    expect(JSON.stringify(r.cuerpo)).not.toContain('invalido"');
  });

  it.each([
    ["sin fields", {}],
    ["campo de más", { fields: {}, otro: 1 }],
    ["nombre de campo raro", { fields: { "A b": "x" } }],
    ["valor que es un objeto", { fields: { telegram_token: { a: 1 } } }],
    ["valor enorme", { fields: { telegram_token: "x".repeat(5001) } }],
  ])("rechaza el cuerpo: %s", async (_n, cuerpo) => {
    expect((await guardar(cuerpo)).status).toBe(422);
  });

  it("un módulo con id raro o inexistente da 404", async () => {
    expect((await guardar({ fields: {} }, "../etc")).status).toBe(404);
  });

  it("desactivar el módulo funciona y deja rastro", async () => {
    await guardar({ fields: { telegram_token: SECRETO } });
    const r = await c.pedir("DELETE /servers/:sid/modules/:mid", undefined, p("notify"));
    expect([r.status, r.cuerpo.deleted]).toEqual([200, true]);
    const texto = JSON.stringify(await bd.execute(sql`SELECT accion FROM auditoria`));
    expect(texto).toContain("servidor.modulo_quitar");
  });

  it("si el MCP no contesta: 502 sin detalles", async () => {
    await mcp.cerrar();
    const r = await guardar({ fields: { telegram_token: SECRETO } });
    expect(r.status).toBe(502);
    expect(JSON.stringify(r.cuerpo)).not.toContain(SECRETO);
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
  });
});

describe("aislamiento y moderación", () => {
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
    expect((await cb.pedir("GET /servers/:sid/modules", undefined, p())).status).toBe(404);
    expect(
      (await cb.pedir("PUT /servers/:sid/modules/:mid", { fields: {} }, p("notify"))).status,
    ).toBe(404);
    expect(
      (await cb.pedir("DELETE /servers/:sid/modules/:mid", undefined, p("notify"))).status,
    ).toBe(404);
  });

  it("una cuenta suspendida no cambia módulos (403)", async () => {
    await bd.execute(sql`SELECT set_config('jah.moderacion','on',false)`);
    await bd.execute(sql`UPDATE "user" SET estado='suspended', suspendido_en=now()`);
    const r = await guardar({ fields: { telegram_token: SECRETO } });
    expect([r.status, r.cuerpo.code]).toEqual([403, "account_suspended"]);
  });
});

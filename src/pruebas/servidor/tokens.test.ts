// @vitest-environment node
// Tokens de gateway (BE-7, paso 7.2): crear (valor una sola vez), listar, revocar, alcance y límites.
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaToken, EsquemaTokenCreado } from "@/datos/http/esquemas";
import { auditoria, servidoresMcp, tokensGateway, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { generarToken, huellaDe, PREFIJO_TOKEN } from "@/servidor/gateway/tokens";
import type { Servidor } from "@/servidor/http/contexto";
import { MAX_TOKENS_ACTIVOS } from "@/servidor/http/manejadoresTokens";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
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
let idInstagram: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  ({ id: idInstagram } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: "http://127.0.0.1:1",
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));
});
afterEach(async () => {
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
const crear = (c: ClientePrueba, cuerpo: unknown, idempotencia?: string) =>
  c.pedir("POST /gateway-tokens", cuerpo, { idempotencia });

describe("el valor del token", () => {
  it("es largo, aleatorio y reconocible; la huella es SHA-256 y no se parece al valor", () => {
    const a = generarToken();
    const b = generarToken();
    expect(a).not.toBe(b);
    expect(a.startsWith(PREFIJO_TOKEN)).toBe(true);
    expect(a).toHaveLength(PREFIJO_TOKEN.length + 43); // 32 bytes en base64url
    expect(huellaDe(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaDe(a)).not.toContain(a);
  });
});

describe("acceso", () => {
  it("sin sesión: 401 en las tres rutas", async () => {
    const c = new ClientePrueba(srv);
    expect((await c.pedir("GET /gateway-tokens")).status).toBe(401);
    expect((await crear(c, { name: "x", scope: "all" })).status).toBe(401);
    expect(
      (
        await c.pedir("DELETE /gateway-tokens/:id", undefined, {
          params: { id: "00000000-0000-0000-0000-000000000000" },
        })
      ).status,
    ).toBe(401);
  });

  it("crear exige el 2FA (403 two_factor_missing); listar sí se puede sin él", async () => {
    const c = await entrar(false);
    const r = await crear(c, { name: "Portátil", scope: "all" });
    expect([r.status, r.cuerpo.code]).toEqual([403, "two_factor_missing"]);
    expect(await bd.select().from(tokensGateway)).toHaveLength(0);
    expect((await c.pedir("GET /gateway-tokens")).status).toBe(200);
  });

  it("crear sin token CSRF se rechaza", async () => {
    const c = await entrar();
    const r = await c.pedir("POST /gateway-tokens", { name: "x", scope: "all" }, { sinCsrf: true });
    expect([r.status, r.cuerpo.code]).toEqual([403, "csrf_invalid"]);
  });
});

describe("crear", () => {
  it("devuelve el valor UNA vez (cumple el contrato del frontend) y en la base solo queda la huella", async () => {
    const c = await entrar();
    const r = await crear(c, { name: "Claude Code — portátil", scope: "all" });
    expect(r.status).toBe(201);
    expect(r.cabeceras.get("cache-control")).toBe("no-store");
    const dato = EsquemaTokenCreado.parse(r.cuerpo);
    expect(dato.token.startsWith(PREFIJO_TOKEN)).toBe(true);
    expect(dato.record).toMatchObject({
      name: "Claude Code — portátil",
      scope: "all",
      status: "active",
    });
    expect(dato.record.last_used_at).toBeNull();

    const [fila] = await bd.select().from(tokensGateway);
    expect(fila.huella).toBe(huellaDe(dato.token));
    expect(JSON.stringify(fila)).not.toContain(dato.token);

    // Ni el listado, ni la auditoría, ni el estado de la base vuelven a contener el valor.
    const lista = await c.pedir("GET /gateway-tokens");
    expect(JSON.stringify(lista.cuerpo)).not.toContain(dato.token);
    expect(JSON.stringify(lista.cuerpo)).not.toContain(fila.huella);
    expect(JSON.stringify(await bd.select().from(auditoria))).not.toContain(dato.token);
  });

  it("el alcance se da por NOMBRE de servidor y se guarda por id; un cambio de nombre no lo rompe", async () => {
    const c = await entrar();
    const r = await crear(c, { name: "Solo Instagram", scope: ["Instagram RecuperaFit"] });
    expect(r.status).toBe(201);
    expect(EsquemaToken.parse(r.cuerpo.record).scope).toEqual(["Instagram RecuperaFit"]);
    const [fila] = await bd.select().from(tokensGateway);
    expect(fila).toMatchObject({ todos: false, servidores: [idInstagram] });

    await bd
      .update(servidoresMcp)
      .set({ nombre: "Instagram (renombrado)" })
      .where(eq(servidoresMcp.id, idInstagram));
    const lista = await c.pedir("GET /gateway-tokens");
    expect(lista.cuerpo.items[0].scope).toEqual(["Instagram (renombrado)"]);
  });

  it("un servidor que no existe, o que es de otra persona, o repetido: 422 (no se adivina)", async () => {
    const c = await entrar();
    const a = await crear(c, { name: "x", scope: ["No existe"] });
    expect([a.status, a.cuerpo.errors]).toEqual([
      422,
      [{ field: "scope", code: "unknown_server" }],
    ]);

    // Servidor de OTRA persona con otro nombre: no se puede apuntar a él.
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Servidor ajeno",
      slug: "ajeno",
      urlAdmin: "http://127.0.0.1:1",
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const b = await crear(c, { name: "x", scope: ["Servidor ajeno"] });
    expect(b.cuerpo.errors).toEqual([{ field: "scope", code: "unknown_server" }]);

    // Dos servidores propios con el MISMO nombre: ambiguo.
    await registrarServidorCola(bd, srv.boveda, {
      propietario: idTitular,
      nombre: "Instagram RecuperaFit",
      slug: "instagram-2",
      urlAdmin: "http://127.0.0.1:1",
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const d = await crear(c, { name: "x", scope: ["Instagram RecuperaFit"] });
    expect(d.cuerpo.errors).toEqual([{ field: "scope", code: "ambiguous_server" }]);
    expect(await bd.select().from(tokensGateway)).toHaveLength(0);
  });

  it("valida el cuerpo: nombre vacío o largo, alcance vacío o raro, campos de más", async () => {
    const c = await entrar();
    for (const cuerpo of [
      { name: "", scope: "all" },
      { name: "x".repeat(81), scope: "all" },
      { name: "x", scope: [] },
      { name: "x", scope: "algunos" },
      { name: "x", scope: "all", extra: 1 },
      { scope: "all" },
    ]) {
      const r = await crear(c, cuerpo);
      expect([r.status, r.cuerpo.code], JSON.stringify(cuerpo)).toEqual([422, "validation_failed"]);
    }
    expect(await bd.select().from(tokensGateway)).toHaveLength(0);
  });

  it("un reintento con la misma Idempotency-Key NO crea otro token (409 already_created)", async () => {
    const c = await entrar();
    expect((await crear(c, { name: "a", scope: "all" }, "clave-1")).status).toBe(201);
    const repetido = await crear(c, { name: "a", scope: "all" }, "clave-1");
    expect([repetido.status, repetido.cuerpo.code]).toEqual([409, "already_created"]);
    expect(JSON.stringify(repetido.cuerpo)).not.toContain(PREFIJO_TOKEN + "x"); // sin valor
    expect(await bd.select().from(tokensGateway)).toHaveLength(1);
    expect((await crear(c, { name: "b", scope: "all" }, "clave-2")).status).toBe(201);
  });

  it(`el máximo de tokens ACTIVOS es ${MAX_TOKENS_ACTIVOS}; revocar uno deja crear otro`, async () => {
    const c = await entrar();
    let primero = "";
    for (let i = 0; i < MAX_TOKENS_ACTIVOS; i++) {
      const r = await crear(c, { name: `t${i}`, scope: "all" });
      expect(r.status).toBe(201);
      if (i === 0) primero = r.cuerpo.record.id;
    }
    const lleno = await crear(c, { name: "uno más", scope: "all" });
    expect([lleno.status, lleno.cuerpo.code]).toEqual([409, "limit_reached"]);
    expect(
      (await c.pedir("DELETE /gateway-tokens/:id", undefined, { params: { id: primero } })).status,
    ).toBe(200);
    expect((await crear(c, { name: "uno más", scope: "all" })).status).toBe(201);
  });
});

describe("listar y revocar", () => {
  it("lista los míos (nuevos primero) con el contrato del frontend; no ve los de otra persona", async () => {
    const c = await entrar();
    await crear(c, { name: "primero", scope: "all" });
    await crear(c, { name: "segundo", scope: ["Instagram RecuperaFit"] });
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    await bd.insert(tokensGateway).values({
      propietario: "otra",
      nombre: "ajeno",
      huella: huellaDe("otro"),
      todos: true,
    });
    const lista = await c.pedir("GET /gateway-tokens");
    expect(lista.status).toBe(200);
    expect(lista.cuerpo.next_cursor).toBeNull();
    const items = lista.cuerpo.items.map((i: unknown) => EsquemaToken.parse(i));
    expect(items.map((i: { name: string }) => i.name)).toEqual(["segundo", "primero"]);
  });

  it("revocar: el token pasa a «revoked»; repetirlo no cambia nada; queda en la auditoría sin el valor", async () => {
    const c = await entrar();
    const creado = await crear(c, { name: "t", scope: "all" });
    const id = creado.cuerpo.record.id;
    const r1 = await c.pedir("DELETE /gateway-tokens/:id", undefined, { params: { id } });
    expect(r1.status).toBe(200);
    expect(EsquemaToken.parse(r1.cuerpo).status).toBe("revoked");
    const [fila] = await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id));
    const cuando = fila.revocadoEn;
    expect(cuando).toBeTruthy();
    const r2 = await c.pedir("DELETE /gateway-tokens/:id", undefined, { params: { id } });
    expect(r2.status).toBe(200);
    const [otra] = await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id));
    expect(otra.revocadoEn?.getTime()).toBe(cuando?.getTime());

    const acciones = await bd.select().from(auditoria).where(eq(auditoria.referencia, id));
    expect(acciones.map((a) => a.accion).sort()).toEqual([
      "token_gateway.crear",
      "token_gateway.revocar",
    ]);
    expect(JSON.stringify(acciones)).not.toContain(creado.cuerpo.token);
  });

  it("el token de otra persona o un id raro dan 404 (no se revela nada)", async () => {
    const c = await entrar();
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const [ajeno] = await bd
      .insert(tokensGateway)
      .values({ propietario: "otra", nombre: "ajeno", huella: huellaDe("z"), todos: true })
      .returning();
    for (const id of [ajeno.id, "no-es-un-id", "00000000-0000-0000-0000-000000000000"]) {
      const r = await c.pedir("DELETE /gateway-tokens/:id", undefined, { params: { id } });
      expect([r.status, r.cuerpo.code], id).toEqual([404, "not_found"]);
    }
    const [intacto] = await bd
      .select()
      .from(tokensGateway)
      .where(and(eq(tokensGateway.id, ajeno.id)));
    expect(intacto.revocadoEn).toBeNull();
  });
});

describe("borrar un token revocado", () => {
  it("un token activo NO se borra (409 not_revoked); revocado sí (204) y desaparece de la lista; repetir da 404", async () => {
    const c = await entrar();
    const id = (await crear(c, { name: "t", scope: "all" })).cuerpo.record.id;
    const activo = await c.pedir("DELETE /gateway-tokens/:id/record", undefined, {
      params: { id },
    });
    expect([activo.status, activo.cuerpo.code]).toEqual([409, "not_revoked"]);
    expect(await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id))).toHaveLength(1);

    await c.pedir("DELETE /gateway-tokens/:id", undefined, { params: { id } });
    const r = await c.pedir("DELETE /gateway-tokens/:id/record", undefined, { params: { id } });
    expect(r.status).toBe(204);
    expect(await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id))).toHaveLength(0);
    expect((await c.pedir("GET /gateway-tokens")).cuerpo.items).toHaveLength(0);

    const otra = await c.pedir("DELETE /gateway-tokens/:id/record", undefined, { params: { id } });
    expect(otra.status).toBe(404);
    const acciones = await bd.select().from(auditoria).where(eq(auditoria.referencia, id));
    expect(acciones.map((a) => a.accion)).toContain("token_gateway.borrar");
  });

  it("sin sesión 401; el token revocado de otra persona o un id raro dan 404 y no se borran", async () => {
    const sin = new ClientePrueba(srv);
    expect(
      (
        await sin.pedir("DELETE /gateway-tokens/:id/record", undefined, {
          params: { id: "00000000-0000-0000-0000-000000000000" },
        })
      ).status,
    ).toBe(401);
    const c = await entrar();
    await bd
      .insert(user)
      .values({ id: "otra2", name: "Otra", email: "otra2@ejemplo.com", rol: "user" });
    const [ajeno] = await bd
      .insert(tokensGateway)
      .values({
        propietario: "otra2",
        nombre: "ajeno",
        huella: huellaDe("q"),
        todos: true,
        revocadoEn: new Date(),
      })
      .returning();
    for (const id of [ajeno.id, "no-es-un-id"]) {
      const r = await c.pedir("DELETE /gateway-tokens/:id/record", undefined, { params: { id } });
      expect([r.status, r.cuerpo.code], id).toEqual([404, "not_found"]);
    }
    expect(
      await bd.select().from(tokensGateway).where(eq(tokensGateway.id, ajeno.id)),
    ).toHaveLength(1);
  });
});

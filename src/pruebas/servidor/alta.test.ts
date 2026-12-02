// @vitest-environment node
// Alta de servidores de la plataforma desde el panel (BE-5, paso 5.6): reautenticación reciente, comprobaciones antes
// de guardar, tokens cifrados y solo para el titular.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaServidor } from "@/datos/http/esquemas";
import {
  VENTANA_REAUTENTICACION_MS,
  marcarReautenticada,
  olvidarReautenticacion,
  reautenticadaReciente,
} from "@/servidor/auth/reautenticacion";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { MAX_SERVIDORES_POR_PERSONA } from "@/servidor/http/manejadoresServidores";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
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
let mcp: McpFalso;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  mcp = new McpFalso();
  await mcp.iniciar();
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  return c;
}
/** Entra y confirma la contraseña (lo que hace la interfaz antes del alta). */
async function entrarConfirmado(): Promise<ClientePrueba> {
  const c = await entrar();
  expect((await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA })).status).toBe(204);
  return c;
}
const cuerpo = (extra: object = {}) => ({
  origin: "platform",
  name: "Instagram RecuperaFit",
  url: mcp.url,
  token: TOKEN_ADMIN_PRUEBA,
  mcp_url: mcp.url,
  mcp_token: TOKEN_MCP_PRUEBA,
  category: "social",
  ...extra,
});
const filas = () => bd.select().from(servidoresMcp);
const acciones = async () => (await bd.select().from(auditoria)).map((f) => f.accion);

describe("POST /auth/reauth", () => {
  it("con la contraseña correcta responde 204 y deja constancia; con una mala, 403 y no cuenta", async () => {
    const c = await entrar();
    const mal = await c.pedir("POST /auth/reauth", { password: "incorrecta" });
    expect([mal.status, mal.cuerpo.code]).toEqual([403, "reauth_failed"]);
    // Sin confirmar, el alta se rechaza.
    const sin = await c.pedir("POST /servers", cuerpo());
    expect([sin.status, sin.cuerpo.code]).toEqual([403, "reauth_required"]);
    const bien = await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    expect(bien.status).toBe(204);
    const acc = await acciones();
    expect(acc).toEqual(expect.arrayContaining(["auth.reautenticar_fallida", "auth.reautenticar"]));
    expect(JSON.stringify(await bd.select().from(auditoria))).not.toContain(CLAVE_PRUEBA);
  });

  it("los fallos seguidos se frenan (429) como en el acceso", async () => {
    const c = await entrar();
    for (let i = 0; i < 5; i++) await c.pedir("POST /auth/reauth", { password: `mal-${i}` });
    const r = await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    expect(r.status).toBe(429);
    expect(Number(r.cabeceras.get("retry-after"))).toBeGreaterThan(0);
  });

  it("exige sesión y CSRF", async () => {
    const anonimo = await new ClientePrueba(srv).pedir(
      "POST /auth/reauth",
      { password: CLAVE_PRUEBA },
      { sinCsrf: true },
    );
    expect(anonimo.status).toBeGreaterThanOrEqual(401);
    const c = await entrar();
    expect(
      (await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA }, { sinCsrf: true })).status,
    ).toBe(403);
  });

  it("la confirmación vale 5 minutos y se puede olvidar (módulo)", () => {
    const t0 = 1_000_000;
    marcarReautenticada("sesion-x", t0);
    expect(VENTANA_REAUTENTICACION_MS).toBe(5 * 60_000);
    expect(reautenticadaReciente("sesion-x", t0 + VENTANA_REAUTENTICACION_MS)).toBe(true);
    expect(reautenticadaReciente("sesion-x", t0 + VENTANA_REAUTENTICACION_MS + 1)).toBe(false);
    expect(reautenticadaReciente("otra-sesion", t0)).toBe(false);
    marcarReautenticada("sesion-y", t0);
    olvidarReautenticacion("sesion-y");
    expect(reautenticadaReciente("sesion-y", t0)).toBe(false);
  });
});

describe("POST /servers (servidor de la plataforma)", () => {
  it("lo da de alta tras comprobarlo, con los tokens cifrados, y no devuelve direcciones ni tokens", async () => {
    const c = await entrarConfirmado();
    const r = await c.pedir("POST /servers", cuerpo({ token_issued_on: "2026-11-20" }));
    expect(r.status).toBe(201);
    expect(r.cuerpo).toMatchObject({
      slug: "instagram-recuperafit",
      name: "Instagram RecuperaFit",
      origin: "platform",
      type: "approval-queue",
      category: "social",
      connected: true,
      status: "online",
      version: 1,
    });
    expect(() => EsquemaServidor.parse(r.cuerpo)).not.toThrow();
    expect(r.cabeceras.get("etag")).toBe('"1"');
    expect(r.cabeceras.get("location")).toBe(`/api/v1/servers/${r.cuerpo.id}`);
    expect(JSON.stringify(r.cuerpo)).not.toContain(mcp.url);
    expect(JSON.stringify(r.cuerpo)).not.toContain(TOKEN_ADMIN_PRUEBA);
    const [f] = await filas();
    expect(f.tokenAdminCifrado).not.toContain(TOKEN_ADMIN_PRUEBA);
    expect(f.tokenMcpCifrado).not.toContain(TOKEN_MCP_PRUEBA);
    expect(srv.boveda.descifrar(f.tokenAdminCifrado ?? "", `servidor:${f.id}:token_admin`)).toBe(
      TOKEN_ADMIN_PRUEBA,
    );
    expect(f.tokenExternoEmitidoEn).toBe("2026-11-20");
    expect(f.ultimoEstado).toBe("online"); // ya comprobado al darlo de alta
    const reg = (await bd.select().from(auditoria)).find((a) => a.accion === "servidor.registrar");
    expect(reg?.detalles).toEqual({
      slug: "instagram-recuperafit",
      categoria: "social",
      via: "panel",
    });
    expect(JSON.stringify(await bd.select().from(auditoria))).not.toContain(TOKEN_ADMIN_PRUEBA);
    // Y aparece en la lista.
    const lista = await c.pedir("GET /servers");
    expect(lista.cuerpo.items.map((s: { id: string }) => s.id)).toContain(r.cuerpo.id);
  });

  it("el slug puede darse a mano; la categoría por defecto es «redes sociales»; sin dirección del MCP también vale", async () => {
    const c = await entrarConfirmado();
    const minimo = cuerpo() as Record<string, unknown>;
    delete minimo.category;
    delete minimo.mcp_url;
    delete minimo.mcp_token;
    // Sin categoría: «redes sociales»; sin slug: sale del nombre.
    const defecto = await c.pedir("POST /servers", minimo);
    expect(defecto.cuerpo).toMatchObject({ slug: "instagram-recuperafit", category: "social" });
    // Con slug y categoría a mano.
    const r = await c.pedir("POST /servers", { ...minimo, slug: "mi-servidor", category: "otros" });
    expect(r.cuerpo).toMatchObject({ slug: "mi-servidor", category: "otros" });
    expect((await filas()).every((f) => f.urlMcp === null)).toBe(true);
  });

  it("solo el titular: un administrador delegado recibe 403 y no se crea nada", async () => {
    const c = await entrarConfirmado();
    await bd.update(user).set({ rol: "admin" }).where(eq(user.id, idTitular));
    const r = await c.pedir("POST /servers", cuerpo());
    expect([r.status, r.cuerpo.code]).toEqual([403, "forbidden"]);
    expect(await filas()).toHaveLength(0);
  });

  it("los servidores externos (BE-6) aún no se pueden dar de alta: 501; sin «origin» tampoco", async () => {
    const c = await entrarConfirmado();
    for (const c2 of [
      { origin: "external", name: "X", url: "https://x.example.com", token: "t" },
      { name: "X" },
    ]) {
      const r = await c.pedir("POST /servers", c2);
      expect([r.status, r.cuerpo.code]).toEqual([501, "not_implemented"]);
    }
    expect(await filas()).toHaveLength(0);
  });

  it("valida los datos y dice qué campo está mal (sin guardar nada)", async () => {
    const c = await entrarConfirmado();
    const casos: [object, string][] = [
      [{ name: "" }, "name"],
      [{ slug: "Mal Slug" }, "slug"],
      [{ token: "corto" }, "token"],
      [{ url: "ftp://interno" }, "url"],
      [{ url: "http://u:p@interno:3001" }, "url"],
      [{ mcp_token: undefined }, "mcp_url"], // la dirección del MCP sin su token
      [{ mcp_token: "x".repeat(10) }, "mcp_token"],
      [{ mcp_token: TOKEN_ADMIN_PRUEBA }, "mcp_token"],
      [{ mcp_url: "no es una url" }, "mcp_url"],
      [{ token_issued_on: "01/12/2026" }, "token_issued_on"],
      [{ category: "inventada" }, "category"],
      [{ extra: 1 }, "extra"],
    ];
    for (const [extra, campo] of casos) {
      const r = await c.pedir("POST /servers", cuerpo(extra));
      expect(r.status, JSON.stringify(extra)).toBe(422);
      expect(r.cuerpo.code).toBe("validation_failed");
      expect(JSON.stringify(r.cuerpo.errors), JSON.stringify(extra)).toContain(`"${campo}"`);
    }
    expect(await filas()).toHaveLength(0);
  });

  it("no guarda nada si el servidor no responde, rechaza el token o no es de cola: 422 server_check_failed con el campo", async () => {
    const c = await entrarConfirmado();
    const fallo = async (extra: object) => {
      const r = await c.pedir("POST /servers", cuerpo(extra));
      expect(r.status).toBe(422);
      expect(r.cuerpo.code).toBe("server_check_failed");
      return r.cuerpo.errors[0] as { field: string; code: string };
    };
    expect(await fallo({ token: "z".repeat(40) })).toEqual({
      field: "token",
      code: "token_rejected",
    });
    expect(await fallo({ url: "http://127.0.0.1:1" })).toEqual({
      field: "url",
      code: "unreachable",
    });
    expect(await fallo({ mcp_token: "q".repeat(40) })).toEqual({
      field: "mcp_token",
      code: "endpoint_token_rejected",
    });
    expect(await fallo({ mcp_url: "http://127.0.0.1:1" })).toEqual({
      field: "mcp_url",
      code: "endpoint_unreachable",
    });
    mcp.capacidades = ["otra-cosa"];
    expect(await fallo({})).toEqual({ field: "url", code: "not_approval_queue" });
    expect(await filas()).toHaveLength(0);
    expect(await acciones()).not.toContain("servidor.registrar");
  });

  it("un slug repetido NO sobrescribe nada (409 already_exists) y hay un máximo por persona (409 limit_reached)", async () => {
    const c = await entrarConfirmado();
    expect((await c.pedir("POST /servers", cuerpo())).status).toBe(201);
    const [antes] = await filas();
    const repetido = await c.pedir("POST /servers", cuerpo({ token: "n".repeat(40) }));
    expect([repetido.status, repetido.cuerpo.code]).toEqual([409, "already_exists"]);
    const [despues] = await filas();
    expect(despues.tokenAdminCifrado).toBe(antes.tokenAdminCifrado);
    expect(despues.nombre).toBe("Instagram RecuperaFit");
    // Máximo por persona.
    for (let i = 0; i < MAX_SERVIDORES_POR_PERSONA - 1; i++) {
      await registrarServidorCola(bd, srv.boveda, {
        propietario: idTitular,
        nombre: `S${i}`,
        slug: `s-${i}`,
        urlAdmin: mcp.url,
        tokenAdmin: TOKEN_ADMIN_PRUEBA,
      });
    }
    const lleno = await c.pedir("POST /servers", cuerpo({ name: "Uno más", slug: "uno-mas" }));
    expect([lleno.status, lleno.cuerpo.code]).toEqual([409, "limit_reached"]);
  });

  it("sin 2FA el titular recibe 403; sin CSRF, rechazado; sin sesión, 401", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const sin2fa = await c.pedir("POST /servers", cuerpo());
    expect([sin2fa.status, sin2fa.cuerpo.code]).toEqual([403, "two_factor_missing"]);
    await activarDosFactoresDelTitular(bd);
    const sinCsrf = await c.pedir("POST /servers", cuerpo(), { sinCsrf: true });
    expect(sinCsrf.status).toBe(403);
    const anonimo = await new ClientePrueba(srv).pedir("POST /servers", cuerpo(), {
      sinCsrf: true,
    });
    expect(anonimo.status).toBeGreaterThanOrEqual(401);
    expect(await filas()).toHaveLength(0);
  });
});

// @vitest-environment node
// Caducidad de tokens (desvío 14/12): tokens de gateway con «caduca en» y «avísame», y vigencia del token de Instagram.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ajustesUsuario, servidoresMcp, tokensGateway, user } from "@/servidor/bd/esquema";
import { obtenerAjustes } from "@/servidor/ajustes/servicio";
import type { Bd } from "@/servidor/bd/tipos";
import { autenticarGateway } from "@/servidor/gateway/autenticar";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import type { Servidor } from "@/servidor/http/contexto";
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
let idServidor: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram",
    slug: "instagram",
    urlAdmin: "http://127.0.0.1:1",
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));
});
afterEach(async () => {
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  return c;
}
const alertas = async () => (await obtenerAjustes(bd, idTitular)).preferences.notices.token_alerts;
const hoy = () => new Date().toISOString().slice(0, 10);

describe("tokens de gateway con caducidad", () => {
  it("sin caducidad indicada: no caduca y no activa ninguna alerta", async () => {
    const c = await entrar();
    const r = await c.pedir("POST /gateway-tokens", { name: "Portátil", scope: "all" });
    expect(r.status).toBe(201);
    expect(r.cuerpo.record).toMatchObject({ expires_at: null, warn_days: null, status: "active" });
    expect(await alertas()).toEqual({ instagram: false, gateway: false });
  });

  it("con «caduca en» y «avísame»: guarda la fecha y activa SOLA la alerta de gateway", async () => {
    const c = await entrar();
    const r = await c.pedir("POST /gateway-tokens", {
      name: "Claude Code",
      scope: "all",
      expires_in_days: 90,
      warn_days: 14,
    });
    expect(r.status).toBe(201);
    const dias = (Date.parse(r.cuerpo.record.expires_at) - Date.now()) / 86_400_000;
    expect(Math.round(dias)).toBe(90);
    expect(r.cuerpo.record.warn_days).toBe(14);
    expect(await alertas()).toEqual({ instagram: false, gateway: true });
  });

  it("rechaza vigencias o antelaciones no permitidas y avisar sin caducidad", async () => {
    const c = await entrar();
    for (const [cuerpo, campo] of [
      [{ expires_in_days: 0 }, "expires_in_days"],
      [{ expires_in_days: 99999 }, "expires_in_days"],
      [{ expires_in_days: 30, warn_days: 10 }, "warn_days"],
      [{ warn_days: 7 }, "expires_in_days"],
    ] as const) {
      const r = await c.pedir("POST /gateway-tokens", { name: "x", scope: "all", ...cuerpo });
      expect(r.status).toBe(422);
      expect(JSON.stringify(r.cuerpo)).toContain(campo);
    }
    expect(await bd.select().from(tokensGateway)).toHaveLength(0);
  });

  it("el gateway rechaza un token caducado igual que uno desconocido", async () => {
    const valor = generarToken();
    await bd.insert(tokensGateway).values({
      propietario: idTitular,
      nombre: "viejo",
      huella: huellaDe(valor),
      todos: true,
      servidores: [],
      expiraEn: new Date(Date.now() - 1000),
    });
    const req = new Request("http://localhost/mcp/instagram", {
      method: "POST",
      headers: { authorization: `Bearer ${valor}` },
    });
    await expect(autenticarGateway(req, srv, "instagram")).rejects.toMatchObject({ status: 401 });
    // La lista lo muestra como caducado.
    const c = await entrar();
    const l = await c.pedir("GET /gateway-tokens");
    expect(l.cuerpo.items[0].status).toBe("expired");
  });
});

describe("caducidad del token de Instagram del servidor", () => {
  const ruta = () => ({ params: { sid: idServidor } });
  const version = async () =>
    (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0].version;

  it("PATCH guarda fecha, «válido por» y antelación; los días se cuentan con esa vigencia y la alerta se activa sola", async () => {
    const c = await entrar();
    const r = await c.pedir(
      "PATCH /servers/:sid",
      { token_issued_on: hoy(), token_valid_days: 90, token_warning_days: 7 },
      { ...ruta(), version: await version() },
    );
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({
      token_issued_on: hoy(),
      token_valid_days: 90,
      token_warning_days: 7,
      token_days_left: 90,
    });
    expect(await alertas()).toEqual({ instagram: true, gateway: false });
  });

  it("rechaza vigencias o antelaciones no permitidas, y avisar sin fecha de emisión", async () => {
    const c = await entrar();
    for (const cuerpo of [
      { token_valid_days: 0 },
      { token_valid_days: 1.5 },
      { token_warning_days: 10 },
      { token_warning_days: 7 }, // el servidor aún no tiene fecha
    ]) {
      const r = await c.pedir("PATCH /servers/:sid", cuerpo, {
        ...ruta(),
        version: await version(),
      });
      expect(r.status).toBe(422);
    }
    expect(await alertas()).toEqual({ instagram: false, gateway: false });
  });

  it("guardar sin «avísame» (null) no activa la alerta y no apaga una ya activa", async () => {
    const c = await entrar();
    await c.pedir(
      "PATCH /servers/:sid",
      { token_issued_on: hoy(), token_warning_days: 14 },
      { ...ruta(), version: await version() },
    );
    expect((await alertas()).instagram).toBe(true);
    const r = await c.pedir(
      "PATCH /servers/:sid",
      { token_warning_days: null },
      { ...ruta(), version: await version() },
    );
    expect(r.cuerpo.token_warning_days).toBeNull();
    expect((await alertas()).instagram).toBe(true);
    expect((await bd.select().from(ajustesUsuario)).length).toBe(1);
  });
});

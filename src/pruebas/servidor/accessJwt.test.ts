// @vitest-environment node
// BE-13 · Cloudflare Access en el backend (ADR-025): el JWT de Access se EXIGE en la API de administración.
// Se firma de verdad (RSA) con una clave de prueba; nada de «aceptar por si acaso».
import { createSign, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leerConfiguracion } from "@/servidor/configuracion";
import {
  exigirAccessAdmin,
  verificarJwtAccess,
  type ClaveJwk,
  type ObtenerClaves,
} from "@/servidor/seguridad/accessJwt";
import type { Servidor } from "@/servidor/http/contexto";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";

const EQUIPO = "server-core.cloudflareaccess.com";
const AUD = "b929654ee12f00f6c6ab0515a3693d21170b7445417be3b8bc6b37f5873b97fa";
const AHORA = 1_800_000_000;

const par = generateKeyPairSync("rsa", { modulusLength: 2048 });
const otro = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = (k: typeof par, kid: string): ClaveJwk => {
  const j = k.publicKey.export({ format: "jwk" }) as { n: string; e: string };
  return { kid, kty: "RSA", n: j.n, e: j.e };
};
const claves: ObtenerClaves = async () => [jwk(par, "k1")];

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
function firmar(
  contenido: Record<string, unknown>,
  {
    clave = par.privateKey,
    kid = "k1",
    alg = "RS256",
  }: { clave?: typeof par.privateKey; kid?: string; alg?: string } = {},
): string {
  const cab = b64({ alg, kid, typ: "JWT" });
  const cuerpo = b64(contenido);
  const f = createSign("RSA-SHA256").update(`${cab}.${cuerpo}`).sign(clave).toString("base64url");
  return `${cab}.${cuerpo}.${f}`;
}
const bueno = (extra: Record<string, unknown> = {}) => ({
  iss: `https://${EQUIPO}`,
  aud: [AUD],
  exp: AHORA + 600,
  iat: AHORA - 10,
  ...extra,
});
const cfg = { equipo: EQUIPO, aud: AUD };
const ok = (jwt: string | null) => verificarJwtAccess(jwt, cfg, claves, AHORA);

describe("verificarJwtAccess", () => {
  it("acepta un JWT válido", async () => {
    expect(await ok(firmar(bueno()))).toBe(true);
  });
  it("rechaza ausente, mal formado o enorme", async () => {
    expect(await ok(null)).toBe(false);
    expect(await ok("a.b")).toBe(false);
    expect(await ok("x".repeat(9000))).toBe(false);
  });
  it("rechaza firma ajena, algoritmo distinto y kid desconocido", async () => {
    expect(await ok(firmar(bueno(), { clave: otro.privateKey }))).toBe(false);
    expect(await ok(firmar(bueno(), { alg: "HS256" }))).toBe(false);
    expect(await ok(firmar(bueno(), { kid: "otra" }))).toBe(false);
  });
  it("rechaza otro emisor, otra aplicación (aud), caducado o aún no válido", async () => {
    expect(await ok(firmar(bueno({ iss: "https://otro.cloudflareaccess.com" })))).toBe(false);
    expect(await ok(firmar(bueno({ aud: ["0".repeat(64)] })))).toBe(false);
    expect(await ok(firmar(bueno({ exp: AHORA - 120 })))).toBe(false);
    expect(await ok(firmar(bueno({ nbf: AHORA + 600 })))).toBe(false);
    expect(await ok(firmar(bueno({ exp: "mañana" })))).toBe(false);
  });
  it("si las claves no se pueden obtener, rechaza (falla cerrado)", async () => {
    expect(await verificarJwtAccess(firmar(bueno()), cfg, async () => [], AHORA)).toBe(false);
  });
});

const peticion = (ruta: string, jwt?: string) =>
  new Request(`https://panel.ejemplo.org${ruta}`, {
    headers: jwt ? { "cf-access-jwt-assertion": jwt } : {},
  });
const on = { ACCESS_MODO: "on" as const, ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD };

describe("exigirAccessAdmin", () => {
  it("modo on: sin JWT válido, 403 en administración; con JWT válido pasa", async () => {
    const adm = "/api/v1/admin/users";
    await expect(exigirAccessAdmin(peticion(adm), on, claves, AHORA)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      exigirAccessAdmin(peticion(adm, firmar(bueno({ aud: ["0".repeat(64)] }))), on, claves, AHORA),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      exigirAccessAdmin(peticion(adm, firmar(bueno())), on, claves, AHORA),
    ).resolves.toBeUndefined();
  });
  it("solo afecta a /api/v1/admin/: el resto de la API no lo necesita", async () => {
    for (const r of [
      "/api/v1/me",
      "/api/v1/auth/login",
      "/api/v1/servers",
      "/api/v1/administrador",
    ])
      await expect(exigirAccessAdmin(peticion(r), on, claves, AHORA)).resolves.toBeUndefined();
  });
  it("modo off (o ausente): no comprueba nada", async () => {
    await expect(
      exigirAccessAdmin(peticion("/api/v1/admin/users"), {}, claves, AHORA),
    ).resolves.toBeUndefined();
    await expect(
      exigirAccessAdmin(peticion("/api/v1/admin/users"), { ACCESS_MODO: "off" }, claves, AHORA),
    ).resolves.toBeUndefined();
  });
  it("modo observar: NO bloquea pero deja un aviso en los logs", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(
      exigirAccessAdmin(
        peticion("/api/v1/admin/users"),
        { ...on, ACCESS_MODO: "observar" },
        claves,
        AHORA,
      ),
    ).resolves.toBeUndefined();
    expect(String(aviso.mock.calls[0]?.[0])).toContain("access_jwt_no_valido_observado");
    aviso.mockRestore();
  });
  it("modo on con datos mal puestos: bloquea (nunca «a medias»)", async () => {
    await expect(
      exigirAccessAdmin(
        peticion("/api/v1/admin/users", firmar(bueno())),
        { ACCESS_MODO: "on" },
        claves,
        AHORA,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("configuración", () => {
  const base = { DATABASE_URL: "x", APP_URL: "https://panel.ejemplo.org", NODE_ENV: "production" };
  it("on/observar exigen dominio de equipo y AUD válidos al arrancar", () => {
    expect(() => leerConfiguracion({ ...base, ACCESS_MODO: "on" })).toThrow(/ACCESS_TEAM_DOMAIN/);
    expect(() =>
      leerConfiguracion({
        ...base,
        ACCESS_MODO: "on",
        ACCESS_TEAM_DOMAIN: "x.com",
        ACCESS_AUD: AUD,
      }),
    ).toThrow();
    expect(() => leerConfiguracion({ ...base, ACCESS_MODO: "ON" })).toThrow();
    expect(
      leerConfiguracion({ ...base, ACCESS_MODO: "on", ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD })
        .ACCESS_MODO,
    ).toBe("on");
    expect(leerConfiguracion(base).ACCESS_MODO).toBeUndefined();
    // Compose pasa las variables sin valor como cadena vacía: equivale a no definidas.
    expect(
      leerConfiguracion({ ...base, ACCESS_MODO: "off", ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "" })
        .ACCESS_MODO,
    ).toBe("off");
  });
});

describe("de punta a punta por el enrutador", () => {
  let srv: Servidor;
  let cerrar: () => Promise<void>;
  let titular: ClientePrueba;
  beforeEach(async () => {
    const s = await crearServidorPrueba();
    srv = s.srv;
    cerrar = s.cerrar;
    titular = new ClientePrueba(srv);
    await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await activarDosFactoresDelTitular(s.bd);
  });
  afterEach(async () => {
    await cerrar();
  });

  it("con Access en `on`, ni el titular con sesión entra en /admin sin el JWT; con el JWT, sí", async () => {
    Object.assign(srv.config, on);
    srv.clavesAccess = claves;
    const sin = await titular.pedir("GET /admin/users");
    expect(sin.status).toBe(403);
    expect(sin.cuerpo.error?.code ?? sin.cuerpo.code).toBe("forbidden");
    const ahora = Math.floor(Date.now() / 1000);
    const jwt = firmar(bueno({ exp: ahora + 600, iat: ahora }));
    const con = await titular.pedir("GET /admin/users", undefined, {
      cabeceras: { "cf-access-jwt-assertion": jwt },
    });
    expect(con.status).toBe(200);
    // El resto de la aplicación sigue igual, sin JWT.
    expect((await titular.pedir("GET /me")).status).toBe(200);
  });
});

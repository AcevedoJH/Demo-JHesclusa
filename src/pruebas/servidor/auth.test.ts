// @vitest-environment node
// Acceso con Better Auth + PGlite: contraseña (argon2id), sesión y segundo factor TOTP.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { account, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Auth } from "@/servidor/auth/auth";
import {
  codigoTotp,
  CLAVE_PRUEBA,
  crearEntornoAuth,
  HuchaCookies,
  secretoDeTotpUri,
} from "./ayudasAuth";

let bd: Bd;
let auth: Auth;
let cerrar: () => Promise<void>;
beforeEach(async () => ({ bd, auth, cerrar } = await crearEntornoAuth()));
afterEach(() => cerrar());

/** Inicia sesión como el titular y devuelve la respuesta, anotando las cookies en la hucha. */
async function entrar(hucha: HuchaCookies, clave = CLAVE_PRUEBA) {
  const r = await auth.api.signInEmail({
    body: { email: "titular@ejemplo.com", password: clave },
    headers: hucha.cabeceras(),
    asResponse: true,
  });
  hucha.absorber(r);
  return r;
}

describe("contraseña y sesión", () => {
  it("la contraseña se guarda como hash argon2id, nunca en claro", async () => {
    const [cuenta] = await bd.select().from(account);
    expect(cuenta.password).toMatch(/^\$argon2id\$/);
    expect(cuenta.password).not.toContain(CLAVE_PRUEBA);
  });

  it("entra con la contraseña correcta y se crea una sesión; la cookie es HttpOnly", async () => {
    const hucha = new HuchaCookies();
    const r = await entrar(hucha);
    expect(r.status).toBe(200);
    expect(r.headers.getSetCookie().join("\n")).toMatch(/HttpOnly/i);
    expect(await bd.select().from(session)).toHaveLength(1);
    const sesion = await auth.api.getSession({ headers: hucha.cabeceras() });
    expect(sesion?.user.email).toBe("titular@ejemplo.com");
  });

  it("con contraseña equivocada no entra y no crea sesión (mismo error con correo inexistente)", async () => {
    const mala = await entrar(new HuchaCookies(), "otra-clave-muy-larga-1");
    expect(mala.status).toBe(401);
    const inexistente = await auth.api.signInEmail({
      body: { email: "nadie@ejemplo.com", password: CLAVE_PRUEBA },
      asResponse: true,
    });
    expect(inexistente.status).toBe(401);
    // La respuesta no distingue «correo inexistente» de «contraseña incorrecta».
    expect(await mala.clone().json()).toEqual(await inexistente.clone().json());
    expect(await bd.select().from(session)).toHaveLength(0);
  });

  it("el registro está cerrado: nadie puede crear una cuenta por la API", async () => {
    const cerrada = (await import("@/servidor/auth/auth")).crearAuth({
      bd,
      secreto: "otro-secreto-de-prueba-0123456789-abcdef",
      urlBase: "http://localhost:3000",
    });
    const r = await cerrada.api.signUpEmail({
      body: { email: "intruso@ejemplo.com", password: CLAVE_PRUEBA, name: "Intruso" },
      asResponse: true,
    });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(await bd.select().from(user).where(eq(user.email, "intruso@ejemplo.com"))).toHaveLength(
      0,
    );
  });

  it("exige contraseñas de al menos 12 caracteres", async () => {
    const r = await auth.api.signUpEmail({
      body: { email: "otra@ejemplo.com", password: "corta", name: "Otra" },
      asResponse: true,
    });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it("cerrar sesión borra la sesión", async () => {
    const hucha = new HuchaCookies();
    await entrar(hucha);
    const r = await auth.api.signOut({ headers: hucha.cabeceras(), asResponse: true });
    hucha.absorber(r);
    expect(await bd.select().from(session)).toHaveLength(0);
    expect(await auth.api.getSession({ headers: hucha.cabeceras() })).toBeNull();
  });
});

describe("segundo factor (TOTP)", () => {
  /** Activa el 2FA del titular y devuelve el secreto, los códigos de recuperación y la hucha ya con sesión. */
  async function activar2FA() {
    const hucha = new HuchaCookies();
    await entrar(hucha);
    const inicio = await auth.api.enableTwoFactor({
      body: { password: CLAVE_PRUEBA },
      headers: hucha.cabeceras(),
    });
    // La respuesta puede ser de dos tipos (TOTP o código por correo): aquí solo usamos TOTP.
    if (inicio.method !== "totp") throw new Error("Se esperaba un segundo factor TOTP");
    const secreto = secretoDeTotpUri(inicio.totpURI);
    const confirmado = await auth.api.verifyTOTP({
      body: { code: codigoTotp(secreto) },
      headers: hucha.cabeceras(),
      asResponse: true,
    });
    hucha.absorber(confirmado);
    return { hucha, secreto, codigosRecuperacion: inicio.backupCodes };
  }

  it("activarlo da 10 códigos de recuperación y el código de una app autenticadora lo confirma", async () => {
    const { codigosRecuperacion } = await activar2FA();
    expect(codigosRecuperacion).toHaveLength(10);
    const [titular] = await bd.select().from(user);
    expect(titular.twoFactorEnabled).toBe(true);
  });

  it("con el 2FA activo, la contraseña sola NO abre sesión: pide el código y con el código entra", async () => {
    const { secreto } = await activar2FA();
    const hucha = new HuchaCookies();
    const r = await entrar(hucha);
    expect(await r.clone().json()).toMatchObject({ twoFactorRedirect: true });
    // Todavía no hay sesión válida.
    expect(await auth.api.getSession({ headers: hucha.cabeceras() })).toBeNull();
    const mal = await auth.api.verifyTOTP({
      body: { code: "000000" },
      headers: hucha.cabeceras(),
      asResponse: true,
    });
    expect(mal.status).toBeGreaterThanOrEqual(400);
    const bien = await auth.api.verifyTOTP({
      body: { code: codigoTotp(secreto) },
      headers: hucha.cabeceras(),
      asResponse: true,
    });
    expect(bien.status).toBe(200);
    hucha.absorber(bien);
    expect((await auth.api.getSession({ headers: hucha.cabeceras() }))?.user.email).toBe(
      "titular@ejemplo.com",
    );
  });

  it("un código de recuperación sirve UNA sola vez", async () => {
    const { codigosRecuperacion } = await activar2FA();
    const intento = async (codigo: string) => {
      const hucha = new HuchaCookies();
      await entrar(hucha);
      return auth.api.verifyBackupCode({
        body: { code: codigo },
        headers: hucha.cabeceras(),
        asResponse: true,
      });
    };
    expect((await intento(codigosRecuperacion[0])).status).toBe(200);
    expect((await intento(codigosRecuperacion[0])).status).toBeGreaterThanOrEqual(400);
  });

  it("el secreto del 2FA y los códigos de recuperación se guardan CIFRADOS", async () => {
    const { secreto, codigosRecuperacion } = await activar2FA();
    const filas = await bd.query.twoFactor.findMany();
    expect(filas).toHaveLength(1);
    expect(filas[0].secret).not.toContain(secreto);
    expect(filas[0].backupCodes).not.toContain(codigosRecuperacion[0]);
  });
});

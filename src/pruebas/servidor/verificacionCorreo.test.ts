// @vitest-environment node
// BE-12 · a4: verificación del correo (`/auth/verify-email`, `/auth/verify-email/resend`).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, user, verification } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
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
let titular: ClientePrueba;
let nueva: ClientePrueba;
let anonimo: ClientePrueba;
let buzon: MensajeCorreo[];
const CORREO = "nueva@ejemplo.com";
const CLAVE_NUEVA = "una-clave-larga-y-segura";

/** Enviador de prueba: guarda lo que «mandaría» y simula un proveedor que acepta todo. */
class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}
const tokenDe = (m: MensajeCorreo) =>
  new URL(/https?:\/\/\S+/.exec(m.texto)![0]).searchParams.get("t")!;

/** El titular invita (el enlace llega por el correo capturado) y la persona se registra. */
async function registrarNueva(correo: string) {
  const inv = await titular.pedir("POST /admin/invitations", {
    email: correo,
    note: "",
    days: 7,
    role: "user",
    permissions: [],
    role_expires_on: null,
  });
  const mail = buzon.find((x) => x.para === correo && x.tipo === "invitation")!;
  const enlace = /https?:\/\/\S+/.exec(mail.texto)![0];
  return anonimo.pedir("POST /auth/register", {
    invitation_token: new URL(enlace).searchParams.get("i"),
    invitation_code: inv.cuerpo.code,
    email: correo,
    password: CLAVE_NUEVA,
    birth_date: "1990-01-01",
    age_declaration: true,
    terms_accepted: true,
    full_name: "Persona de Prueba",
    identity_declaration: true,
  });
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon = [];
  srv.correo = new EnviadorCaptura();
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);
  expect((await registrarNueva(CORREO)).status).toBe(201);
  nueva = new ClientePrueba(srv);
});
afterEach(async () => {
  await cerrarBd();
});

const verificado = async () =>
  (await bd.select().from(user).where(eq(user.email, CORREO)))[0]!.emailVerified;

describe("verificación del correo", () => {
  it("al registrarse se manda un enlace y la cuenta sigue sin verificar", async () => {
    const m = buzon.find((x) => x.para === CORREO && x.asunto.includes("Confirma"));
    expect(m).toBeDefined();
    expect(await verificado()).toBe(false);
  });

  it("el enlace verifica una sola vez y deja rastro sin el correo", async () => {
    const token = tokenDe(buzon.find((x) => x.para === CORREO && x.asunto.includes("Confirma"))!);
    expect((await anonimo.pedir("POST /auth/verify-email", { token })).status).toBe(204);
    expect(await verificado()).toBe(true);
    const otra = await anonimo.pedir("POST /auth/verify-email", { token });
    expect([otra.status, otra.cuerpo.code]).toEqual([422, "invalid_token"]);
    const acciones = (await bd.select().from(auditoria)).map((a) => a.accion);
    expect(acciones).toContain("cuenta.verificar_correo");
    expect(JSON.stringify(await bd.select().from(auditoria))).not.toContain(CORREO);
  });

  it("un token desconocido o caducado da el mismo error neutro", async () => {
    const mal = await anonimo.pedir("POST /auth/verify-email", { token: "x".repeat(43) });
    expect([mal.status, mal.cuerpo.code]).toEqual([422, "invalid_token"]);
    const token = tokenDe(buzon.find((x) => x.para === CORREO && x.asunto.includes("Confirma"))!);
    await bd.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    const cad = await anonimo.pedir("POST /auth/verify-email", { token });
    expect([cad.status, cad.cuerpo.code]).toEqual([422, "invalid_token"]);
    expect(await verificado()).toBe(false);
  });

  it("reenviar exige esperar 10 min, invalida el enlace anterior y deja uno nuevo", async () => {
    await nueva.pedir("POST /auth/login", { email: CORREO, password: CLAVE_NUEVA });
    const primero = tokenDe(buzon.at(-1)!);
    const pronto = await nueva.pedir("POST /auth/verify-email/resend", {});
    expect(pronto.status).toBe(429);
    await bd.update(verification).set({ createdAt: new Date(Date.now() - 11 * 60_000) });
    const r = await nueva.pedir("POST /auth/verify-email/resend", {});
    expect([r.status, r.cuerpo.delivered]).toEqual([202, true]);
    const segundo = tokenDe(buzon.at(-1)!);
    expect(segundo).not.toBe(primero);
    expect((await anonimo.pedir("POST /auth/verify-email", { token: primero })).status).toBe(422);
    expect((await anonimo.pedir("POST /auth/verify-email", { token: segundo })).status).toBe(204);
  });

  it("reenviar a quien ya verificó da 409 y sin sesión 401", async () => {
    expect((await anonimo.pedir("POST /auth/verify-email/resend", {})).status).toBe(401);
    expect((await titular.pedir("POST /auth/verify-email/resend", {})).status).toBe(409);
  });

  it("un proveedor que falla no rompe el registro", async () => {
    const capturador = srv.correo;
    srv.correo = {
      // Cae solo el correo de verificación; el de la invitación sale.
      enviar: async (m) => {
        if (m.asunto.includes("Confirma")) throw new Error("proveedor caído");
        return capturador.enviar(m);
      },
    };
    const r = await registrarNueva("otra@ejemplo.com");
    expect(r.status).toBe(201);
  });
});

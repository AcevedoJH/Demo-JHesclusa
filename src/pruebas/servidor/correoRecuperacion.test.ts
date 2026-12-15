// @vitest-environment node
// Correo de recuperación opcional (2026-12-11, doc 20 §3.3): ponerlo, confirmarlo, quitarlo y usarlo al recuperar la clave.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { user, verification } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { esperarRecuperaciones } from "@/servidor/http/manejadoresRecuperacion";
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
let anonimo: ClientePrueba;
let persona: ClientePrueba;
let buzon: MensajeCorreo[];
const CORREO = "nueva@ejemplo.com";
const REC = "respaldo@ejemplo.com";
const CLAVE = "una-clave-larga-y-segura";

class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}
const tokenDe = (m: MensajeCorreo) =>
  new URL(/https?:\/\/\S+/.exec(m.texto)![0]).searchParams.get("t")!;
const a = (para: string) => buzon.filter((m) => m.para === para);

async function registrar(correo: string) {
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
    password: CLAVE,
    birth_date: "1990-01-01",
    age_declaration: true,
    terms_accepted: true,
    full_name: "Persona de Prueba",
    identity_declaration: true,
  });
}
const poner = (email = REC, cliente = persona) =>
  cliente.pedir("PUT /me/recovery-email", { email });
const fila = async () => (await bd.select().from(user).where(eq(user.email, CORREO)))[0]!;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon = [];
  srv.correo = new EnviadorCaptura();
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);
  expect((await registrar(CORREO)).status).toBe(201);
  persona = new ClientePrueba(srv);
  await persona.pedir("POST /auth/login", { email: CORREO, password: CLAVE });
  buzon = [];
});
afterEach(async () => {
  await cerrarBd();
});

describe("poner y confirmar el correo de recuperación", () => {
  it("lo guarda sin confirmar, manda el enlace SOLO a ese correo y no se usa hasta confirmarlo", async () => {
    expect((await poner()).status).toBe(204);
    const f = await fila();
    expect(f.correoRecuperacion).toBe(REC);
    expect(f.correoRecuperacionVerificado).toBe(false);
    expect(a(REC)).toHaveLength(1);
    expect(a(CORREO)).toHaveLength(0);
    const perfil = (await persona.pedir("GET /me")).cuerpo;
    expect(perfil.recovery_email).toBe(REC);
    expect(perfil.recovery_email_verified).toBe(false);
  });

  it("el enlace lo confirma (un solo uso) y NO manda ningún aviso al correo de acceso", async () => {
    await poner();
    const token = tokenDe(a(REC)[0]!);
    expect((await anonimo.pedir("POST /auth/recovery-email/confirm", { token })).status).toBe(204);
    expect((await fila()).correoRecuperacionVerificado).toBe(true);
    expect(a(CORREO)).toHaveLength(0);
    const otra = await anonimo.pedir("POST /auth/recovery-email/confirm", { token });
    expect(otra.status).toBe(422);
    expect(otra.cuerpo.code).toBe("invalid_token");
  });

  it("un token inventado o caducado da el mismo error", async () => {
    expect(
      (await anonimo.pedir("POST /auth/recovery-email/confirm", { token: "x".repeat(30) })).status,
    ).toBe(422);
    await poner();
    const token = tokenDe(a(REC)[0]!);
    await bd.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await anonimo.pedir("POST /auth/recovery-email/confirm", { token })).status).toBe(422);
  });

  it("exige sesión pero NO contraseña (el cuerpo con contraseña se rechaza)", async () => {
    expect((await poner(REC, anonimo)).status).toBe(401);
    expect(
      (await persona.pedir("PUT /me/recovery-email", { email: REC, password: CLAVE })).status,
    ).toBe(422);
    expect(a(REC)).toHaveLength(0);
  });

  it("pedirlo dos veces seguidas espera 5 minutos", async () => {
    await poner();
    expect((await poner("otro@ejemplo.com")).status).toBe(429);
  });

  it("puede ser el mismo que el de acceso: sin enlace si el de acceso ya está verificado", async () => {
    await bd.update(user).set({ emailVerified: true }).where(eq(user.email, CORREO));
    expect((await poner(CORREO)).status).toBe(204);
    const f = await fila();
    expect(f.correoRecuperacion).toBe(CORREO);
    expect(f.correoRecuperacionVerificado).toBe(true);
    expect(a(CORREO)).toHaveLength(0);
  });

  it("quitarlo no pide contraseña, lo borra y NO avisa por correo; sin sesión, 401", async () => {
    await poner();
    await anonimo.pedir("POST /auth/recovery-email/confirm", { token: tokenDe(a(REC)[0]!) });
    buzon = [];
    expect((await anonimo.pedir("DELETE /me/recovery-email", {})).status).toBe(401);
    expect((await persona.pedir("DELETE /me/recovery-email", {})).status).toBe(204);
    const f = await fila();
    expect(f.correoRecuperacion).toBeNull();
    expect(f.correoRecuperacionVerificado).toBe(false);
    expect(buzon).toHaveLength(0);
  });
});

describe("recuperar la contraseña con correo de recuperación", () => {
  async function conRecuperacionConfirmada() {
    await poner();
    await anonimo.pedir("POST /auth/recovery-email/confirm", { token: tokenDe(a(REC)[0]!) });
    buzon = [];
  }
  const olvide = async (email: string) => {
    const r = await anonimo.pedir("POST /auth/password/forgot", { email });
    await esperarRecuperaciones();
    return r;
  };

  it("sin correo de recuperación: el enlace va solo al que se escribe", async () => {
    expect((await olvide(CORREO)).status).toBe(202);
    expect(a(CORREO)).toHaveLength(1);
    expect(buzon).toHaveLength(1);
  });

  it("escribiendo el de acceso: enlace a ese y COPIA al de recuperación (mismo enlace)", async () => {
    await conRecuperacionConfirmada();
    await olvide(CORREO);
    expect(a(CORREO)).toHaveLength(1);
    expect(a(REC)).toHaveLength(1);
    expect(tokenDe(a(CORREO)[0]!)).toBe(tokenDe(a(REC)[0]!));
  });

  it("escribiendo el de recuperación: funciona y la copia va al de acceso", async () => {
    await conRecuperacionConfirmada();
    await olvide(REC);
    expect(a(REC)).toHaveLength(1);
    expect(a(CORREO)).toHaveLength(1);
  });

  it("un correo de recuperación SIN confirmar no sirve para recuperar", async () => {
    await poner();
    buzon = [];
    expect((await olvide(REC)).status).toBe(202);
    expect(buzon).toHaveLength(0);
  });

  it("el mismo en los dos: un solo correo, sin duplicados", async () => {
    await bd.update(user).set({ emailVerified: true }).where(eq(user.email, CORREO));
    await poner(CORREO);
    buzon = [];
    await olvide(CORREO);
    expect(buzon).toHaveLength(1);
  });

  it("un correo de recuperación compartido por dos cuentas no adivina cuál es", async () => {
    await conRecuperacionConfirmada();
    const [otro] = await bd.select().from(user).where(eq(user.email, CORREO_TITULAR));
    await bd
      .update(user)
      .set({ correoRecuperacion: REC, correoRecuperacionVerificado: true })
      .where(eq(user.id, otro!.id));
    buzon = [];
    expect((await olvide(REC)).status).toBe(202);
    expect(buzon).toHaveLength(0);
  });

  it("la respuesta es la misma exista o no la cuenta", async () => {
    const r1 = await olvide("nadie@ejemplo.com");
    expect(r1.status).toBe(202);
    expect(buzon).toHaveLength(0);
  });
});

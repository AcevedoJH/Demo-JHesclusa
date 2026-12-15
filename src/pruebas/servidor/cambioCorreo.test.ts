// @vitest-environment node
// BE-2: cambio de correo (`PATCH /me`, `/auth/email-change/confirm`, `/auth/email-change/revert`).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, cambiosCorreo, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { limpiarCambiosCorreo } from "@/servidor/http/manejadoresCambioCorreo";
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
const NUEVO = "cambiada@ejemplo.com";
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
const pedir = (email = NUEVO, password = CLAVE, cliente = persona) =>
  cliente.pedir("PATCH /me", { email, password });
const correoActual = async () =>
  (
    await bd
      .select()
      .from(user)
      .where(eq(user.id, await idDe()))
  )[0]!.email;
async function idDe() {
  const [f] = await bd.select().from(cambiosCorreo);
  if (f) return f.userId;
  return (await bd.select().from(user).where(eq(user.email, CORREO)))[0]!.id;
}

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

describe("pedir el cambio", () => {
  it("con la contraseña: manda el enlace al correo NUEVO, queda pendiente y el correo actual no cambia", async () => {
    const r = await pedir();
    expect(r.status).toBe(204);
    const [m] = a(NUEVO);
    expect(m?.html).toContain("<!DOCTYPE html>");
    expect(tokenDe(m!).length).toBeGreaterThan(20);
    expect(a(CORREO)).toHaveLength(0);
    const yo = await persona.pedir("GET /me");
    expect([yo.cuerpo.email, yo.cuerpo.pending_email]).toEqual([CORREO, NUEVO]);
  });

  it("contraseña incorrecta → 403 reauth_failed y no se manda nada", async () => {
    const r = await pedir(NUEVO, "no-es-esta-1234");
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_failed"]);
    expect(buzon).toHaveLength(0);
  });

  it("el mismo correo o uno mal escrito → 422; sin sesión → 401", async () => {
    expect((await pedir(CORREO)).status).toBe(422);
    expect((await pedir("no-es-un-correo")).status).toBe(422);
    expect((await pedir(NUEVO, CLAVE, anonimo)).status).toBe(401);
  });

  it("si la dirección ya tiene cuenta responde igual pero no manda nada (no se revela)", async () => {
    const r = await pedir(CORREO_TITULAR);
    expect(r.status).toBe(204);
    expect(buzon).toHaveLength(0);
    expect((await persona.pedir("GET /me")).cuerpo.pending_email).toBeNull();
  });

  it("espera de 5 minutos; luego el enlace nuevo invalida el anterior", async () => {
    await pedir();
    const primero = tokenDe(a(NUEVO)[0]!);
    expect((await pedir("otra@ejemplo.com")).status).toBe(429);
    await bd.update(cambiosCorreo).set({ creadoEn: new Date(Date.now() - 6 * 60_000) });
    expect((await pedir("otra@ejemplo.com")).status).toBe(204);
    const viejo = await anonimo.pedir("POST /auth/email-change/confirm", { token: primero });
    expect([viejo.status, viejo.cuerpo.code]).toEqual([422, "invalid_token"]);
  });

  it("deja rastro en la auditoría sin direcciones", async () => {
    await pedir();
    const filas = await bd.select().from(auditoria);
    expect(filas.map((f) => f.accion)).toContain("cuenta.cambiar_correo_pedir");
    const texto = JSON.stringify(filas);
    expect(texto).not.toContain(NUEVO);
    expect(texto).not.toContain(CORREO);
  });
});

describe("confirmar desde el correo nuevo", () => {
  async function confirmado() {
    await pedir();
    const token = tokenDe(a(NUEVO)[0]!);
    const r = await anonimo.pedir("POST /auth/email-change/confirm", { token });
    return { r, token };
  }

  it("aplica el cambio, verifica la dirección, avisa al correo ANTIGUO con enlace para revertir y gasta el enlace", async () => {
    const { r, token } = await confirmado();
    expect(r.status).toBe(204);
    expect(await correoActual()).toBe(NUEVO);
    const [fila] = await bd.select().from(user).where(eq(user.email, NUEVO));
    expect(fila?.emailVerified).toBe(true);
    const aviso = a(CORREO)[0];
    expect(aviso?.asunto).toContain("ha cambiado");
    expect(aviso?.html).toContain("<!DOCTYPE html>");
    expect(tokenDe(aviso!).length).toBeGreaterThan(20);
    const otra = await anonimo.pedir("POST /auth/email-change/confirm", { token });
    expect([otra.status, otra.cuerpo.code]).toEqual([422, "invalid_token"]);
    // Se entra con la nueva dirección y ya no con la antigua.
    const c = new ClientePrueba(srv);
    expect((await c.pedir("POST /auth/login", { email: NUEVO, password: CLAVE })).status).toBe(200);
    expect(
      (await new ClientePrueba(srv).pedir("POST /auth/login", { email: CORREO, password: CLAVE }))
        .status,
    ).not.toBe(200);
  });

  it("token desconocido o caducado: el mismo error neutro y no cambia nada", async () => {
    const mal = await anonimo.pedir("POST /auth/email-change/confirm", { token: "x".repeat(43) });
    expect([mal.status, mal.cuerpo.code]).toEqual([422, "invalid_token"]);
    await pedir();
    const token = tokenDe(a(NUEVO)[0]!);
    await bd.update(cambiosCorreo).set({ caducaEn: new Date(Date.now() - 1000) });
    const cad = await anonimo.pedir("POST /auth/email-change/confirm", { token });
    expect([cad.status, cad.cuerpo.code]).toEqual([422, "invalid_token"]);
    expect(await correoActual()).toBe(CORREO);
  });

  it("si mientras tanto otra cuenta se queda con esa dirección, no se aplica", async () => {
    await pedir();
    const token = tokenDe(a(NUEVO)[0]!);
    await bd.update(user).set({ email: NUEVO }).where(eq(user.email, CORREO_TITULAR));
    const r = await anonimo.pedir("POST /auth/email-change/confirm", { token });
    expect([r.status, r.cuerpo.code]).toEqual([422, "invalid_token"]);
  });
});

describe("revertir desde el correo antiguo", () => {
  async function conCambioHecho() {
    await pedir();
    await anonimo.pedir("POST /auth/email-change/confirm", { token: tokenDe(a(NUEVO)[0]!) });
    return tokenDe(a(CORREO)[0]!);
  }

  it("devuelve la dirección antigua, cierra TODAS las sesiones, avisa y gasta el enlace", async () => {
    const token = await conCambioHecho();
    const abierta = new ClientePrueba(srv);
    await abierta.pedir("POST /auth/login", { email: NUEVO, password: CLAVE });
    const r = await anonimo.pedir("POST /auth/email-change/revert", { token });
    expect(r.status).toBe(204);
    expect(
      await bd
        .select()
        .from(session)
        .where(eq(session.userId, await idDe2())),
    ).toEqual([]);
    expect((await abierta.pedir("GET /me")).status).toBe(401);
    expect(
      (await new ClientePrueba(srv).pedir("POST /auth/login", { email: CORREO, password: CLAVE }))
        .status,
    ).toBe(200);
    expect(a(CORREO).some((m) => m.asunto.includes("deshecho"))).toBe(true);
    expect(await bd.select().from(cambiosCorreo)).toEqual([]);
    const otra = await anonimo.pedir("POST /auth/email-change/revert", { token });
    expect([otra.status, otra.cuerpo.code]).toEqual([422, "invalid_token"]);
  });

  it("pasados los 7 días el enlace ya no sirve", async () => {
    const token = await conCambioHecho();
    await bd.update(cambiosCorreo).set({ revertirHasta: new Date(Date.now() - 1000) });
    const r = await anonimo.pedir("POST /auth/email-change/revert", { token });
    expect([r.status, r.cuerpo.code]).toEqual([422, "invalid_token"]);
    expect((await bd.select().from(user).where(eq(user.email, NUEVO))).length).toBe(1);
  });

  it("el enlace de confirmar no vale para revertir ni al revés", async () => {
    await pedir();
    const confirmar = tokenDe(a(NUEVO)[0]!);
    expect(
      (await anonimo.pedir("POST /auth/email-change/revert", { token: confirmar })).status,
    ).toBe(422);
    await anonimo.pedir("POST /auth/email-change/confirm", { token: confirmar });
    const revertir = tokenDe(a(CORREO)[0]!);
    expect(
      (await anonimo.pedir("POST /auth/email-change/confirm", { token: revertir })).status,
    ).toBe(422);
  });

  it("si otra persona tomó la dirección antigua, no se puede devolver", async () => {
    const token = await conCambioHecho();
    await bd.update(user).set({ email: CORREO }).where(eq(user.email, CORREO_TITULAR));
    const r = await anonimo.pedir("POST /auth/email-change/revert", { token });
    expect([r.status, r.cuerpo.code]).toEqual([422, "invalid_token"]);
  });
});

describe("limpieza diaria", () => {
  it("borra lo caducado y lo ya sin plazo; conserva lo vigente", async () => {
    await pedir();
    await limpiarCambiosCorreo(srv);
    expect(await bd.select().from(cambiosCorreo)).toHaveLength(1);
    await bd.update(cambiosCorreo).set({ caducaEn: new Date(Date.now() - 1000) });
    await limpiarCambiosCorreo(srv);
    expect(await bd.select().from(cambiosCorreo)).toHaveLength(0);
  });
});

async function idDe2() {
  return (
    (await bd.select().from(user).where(eq(user.email, CORREO)))[0]?.id ??
    (await bd.select().from(user).where(eq(user.email, NUEVO)))[0]!.id
  );
}

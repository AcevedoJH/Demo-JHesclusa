// @vitest-environment node
// Verificación en dos pasos POR CORREO: activarla, entrar con ella, y límites (solo usuarios normales, no vale para acciones sensibles).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, twoFactor, user } from "@/servidor/bd/esquema";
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
let anonimo: ClientePrueba;
let delegada: ClientePrueba;
let idDelegada: string;
const CORREO = "delegada@ejemplo.com";
const CLAVE = "una-clave-larga-y-segura";
const buzon: MensajeCorreo[] = [];
class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}

const invitar = (c: ClientePrueba, email: string, role: "user" | "admin" = "user") =>
  c.pedir("POST /admin/invitations", {
    email,
    note: "",
    days: 7,
    role,
    permissions: role === "admin" ? ["moderation_manage"] : [],
    role_expires_at: null,
  });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon.length = 0;
  srv.correo = new EnviadorCaptura();

  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);

  const inv = await invitar(titular, CORREO);
  const mail = buzon.find((x) => x.para === CORREO && x.tipo === "invitation")!;
  const enlace = /https?:\/\/\S+/.exec(mail.texto)![0];
  expect(
    (
      await anonimo.pedir("POST /auth/register", {
        invitation_token: new URL(enlace).searchParams.get("i"),
        invitation_code: inv.cuerpo.code,
        email: CORREO,
        password: CLAVE,
        birth_date: "1990-01-01",
        age_declaration: true,
        terms_accepted: true,
        full_name: "Persona de Prueba",
        identity_declaration: true,
      })
    ).status,
  ).toBe(201);
  delegada = new ClientePrueba(srv);
  await delegada.pedir("POST /auth/login", { email: CORREO, password: CLAVE });
  idDelegada = (await bd.select().from(user).where(eq(user.email, CORREO)))[0]!.id;
});
afterEach(() => cerrarBd());

/** El último código de 6 dígitos que llegó por correo a CORREO. */
const ultimoCodigo = () => {
  const m = [...buzon].reverse().find((x) => x.para === CORREO && /\b\d{6}\b/.test(x.texto));
  return m ? /\b(\d{6})\b/.exec(m.texto)![1]! : null;
};

async function activarPorCorreo() {
  expect((await delegada.pedir("POST /auth/2fa/email/start", { password: CLAVE })).status).toBe(
    204,
  );
  const codigo = ultimoCodigo()!;
  return delegada.pedir("POST /auth/2fa/email/confirm", { code: codigo });
}

describe("2FA por correo", () => {
  it("se activa con el código del correo y el perfil dice que es por correo", async () => {
    const r = await activarPorCorreo();
    expect(r.status).toBe(200);
    const yo = await delegada.pedir("GET /me");
    expect(yo.cuerpo).toMatchObject({ two_factor_enabled: true, two_factor_method: "email" });
    const m = buzon.find((x) => x.para === CORREO && /\d{6}/.test(x.texto))!;
    expect(m.asunto).not.toMatch(/\d{6}/); // el código no va en el asunto
    expect(
      (await bd.select().from(auditoria)).some((f) => f.accion === "dos_factores.activar_correo"),
    ).toBe(true);
  });

  it("un código malo no lo activa y la contraseña mala no manda nada", async () => {
    buzon.length = 0;
    expect(
      (await delegada.pedir("POST /auth/2fa/email/start", { password: "otra-clave-larga-1" }))
        .status,
    ).toBe(403);
    expect(buzon).toHaveLength(0);
    await delegada.pedir("POST /auth/2fa/email/start", { password: CLAVE });
    const malo = ultimoCodigo() === "000000" ? "111111" : "000000";
    expect((await delegada.pedir("POST /auth/2fa/email/confirm", { code: malo })).status).toBe(422);
    const yo = await delegada.pedir("GET /me");
    expect(yo.cuerpo.two_factor_enabled).toBe(false);
  });

  it("al entrar pide el código, que llega por correo; el segundo factor por correo no abre sesión sin él", async () => {
    await activarPorCorreo();
    const otro = new ClientePrueba(srv);
    const l = await otro.pedir("POST /auth/login", { email: CORREO, password: CLAVE });
    expect(l.cuerpo).toMatchObject({ two_factor_required: true, two_factor_method: "email" });
    expect((await otro.pedir("GET /me")).status).toBe(401);
    buzon.length = 0;
    expect((await otro.pedir("POST /auth/login/2fa/email/send", {})).status).toBe(204);
    const codigo = ultimoCodigo()!;
    const malo = codigo === "000000" ? "111111" : "000000";
    expect((await otro.pedir("POST /auth/login/2fa", { email_code: malo })).status).toBe(422);
    const ok = await otro.pedir("POST /auth/login/2fa", { email_code: codigo });
    expect(ok.status).toBe(200);
    expect((await otro.pedir("GET /me")).status).toBe(200);
  });

  it("NO vale para acciones sensibles (tokens de gateway) ni para dar permisos de administración", async () => {
    await activarPorCorreo();
    const t = await delegada.pedir("POST /gateway-tokens", { name: "x", scope: "all" });
    expect([t.status, t.cuerpo.code]).toEqual([403, "two_factor_missing"]);
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const r = await titular.pedir(
      "PUT /admin/users/:id/admin-role",
      { role: "admin", permissions: ["moderation_manage"] },
      { params: { id: idDelegada } },
    );
    expect([r.status, r.cuerpo.code]).toEqual([409, "two_factor_missing"]);
  });

  it("el código no se envía a quien tiene aplicación autenticadora ni a titular/delegados", async () => {
    // Con aplicación confirmada: el envío se descarta (y la respuesta es igual).
    await bd
      .insert(twoFactor)
      .values({ id: "tf-2", secret: "x", backupCodes: "y", userId: idDelegada, verified: true });
    await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, idDelegada));
    const otro = new ClientePrueba(srv);
    await otro.pedir("POST /auth/login", { email: CORREO, password: CLAVE });
    buzon.length = 0;
    expect((await otro.pedir("POST /auth/login/2fa/email/send", {})).status).toBe(204);
    expect(buzon.filter((m) => m.para === CORREO)).toHaveLength(0);
    // El titular no puede elegir el correo.
    const r = await titular.pedir("POST /auth/2fa/email/start", { password: CLAVE_PRUEBA });
    expect(r.status).toBe(403);
  });

  it("se puede desactivar con la contraseña y el reinicio del titular también lo quita", async () => {
    await activarPorCorreo();
    expect((await delegada.pedir("POST /auth/2fa/disable", { password: CLAVE })).status).toBe(204);
    expect((await delegada.pedir("GET /me")).cuerpo.two_factor_enabled).toBe(false);
    await activarPorCorreo();
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const r = await titular.pedir(
      "POST /admin/users/:id/2fa/reset",
      {},
      { params: { id: idDelegada } },
    );
    expect(r.status).toBe(200);
  });
});

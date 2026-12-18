// @vitest-environment node
// `POST /admin/users/:id/2fa/reset`: el titular reinicia la verificación en dos pasos de una cuenta.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, session, twoFactor, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ponerAplicacion2fa,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let anonimo: ClientePrueba;
let delegada: ClientePrueba;
let idTitular: string;
let idDelegada: string;
const CORREO = "delegada@ejemplo.com";
const CLAVE = "una-clave-larga-y-segura";
const UUID = "00000000-0000-4000-8000-000000000000";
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
  idTitular = (await bd.select().from(user))[0]!.id;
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
  await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, idDelegada));
  await ponerAplicacion2fa(bd, idDelegada);
  await bd
    .insert(twoFactor)
    .values({ id: "tf-1", secret: "x", backupCodes: "y", userId: idDelegada });
});
afterEach(() => cerrarBd());

const reiniciar = async (c: ClientePrueba, id: string, reauth = true) => {
  if (reauth) await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  return c.pedir("POST /admin/users/:id/2fa/reset", {}, { params: { id } });
};

describe("POST /admin/users/:id/2fa/reset", () => {
  it("borra la clave, desactiva el 2FA, cierra sus sesiones, avisa y deja auditoría", async () => {
    buzon.length = 0;
    const r = await reiniciar(titular, idDelegada);
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ id: idDelegada, two_factor_enabled: false });
    expect(await bd.select().from(twoFactor).where(eq(twoFactor.userId, idDelegada))).toHaveLength(
      0,
    );
    expect(await bd.select().from(session).where(eq(session.userId, idDelegada))).toHaveLength(0);
    expect(buzon.filter((m) => m.para === CORREO)).toHaveLength(1);
    expect(buzon[0]!.texto).not.toMatch(/token|código de recuperación: /i);
    const filas = await bd.select().from(auditoria);
    expect(filas.some((f) => f.accion === "dos_factores.reiniciar")).toBe(true);
    // Ya no tiene 2FA: repetirlo no es posible.
    expect((await reiniciar(titular, idDelegada)).status).toBe(409);
  });

  it("exige contraseña reciente, rol de titular y no toca al titular", async () => {
    const sin = await reiniciar(titular, idDelegada, false);
    expect([sin.status, sin.cuerpo.code]).toEqual([403, "reauth_required"]);
    expect((await reiniciar(delegada, idTitular)).status).toBe(403);
    const t = await reiniciar(titular, idTitular);
    expect([t.status, t.cuerpo.code]).toEqual([403, "owner_immutable"]);
    expect((await reiniciar(anonimo, idDelegada, false)).status).toBe(401);
  });

  it("una cuenta que no existe da 404", async () => {
    expect((await reiniciar(titular, UUID)).status).toBe(404);
  });
});

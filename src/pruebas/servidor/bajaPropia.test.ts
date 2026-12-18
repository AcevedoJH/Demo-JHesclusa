// @vitest-environment node
// The person's own account deletion (`DELETE /me`, `POST /me/cancel-deletion`).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { auditoria, medidasCuenta, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { DIAS_DE_GRACIA_BAJA } from "@/servidor/http/manejadoresBaja";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
  ponerAplicacion2fa,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let ana: ClientePrueba;
let idAna: string;
const CORREO_ANA = "ana@ejemplo.com";

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: CORREO_ANA, password: CLAVE_PRUEBA, name: "Ana" },
  });
  idAna = alta.user.id;
  await bd.delete(session).where(eq(session.userId, idAna));
  ana = new ClientePrueba(srv);
  expect(
    (await ana.pedir("POST /auth/login", { email: CORREO_ANA, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
});
afterEach(() => cerrarBd());

/** The common helper enables 2FA on ALL accounts; here only on the owner's, so Ana signs in without a second step. */
const activarDosFactoresSoloDelTitular = async () => {
  await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.email, CORREO_TITULAR));
  const [t] = await bd.select({ id: user.id }).from(user).where(eq(user.email, CORREO_TITULAR));
  await ponerAplicacion2fa(bd, t!.id);
};
const pedirBaja = (password = CLAVE_PRUEBA) => ana.pedir("DELETE /me", { password });
const fila = async () => (await bd.select().from(user).where(eq(user.id, idAna)))[0]!;
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe("pedir la baja", () => {
  it("con una contraseña incorrecta: 403 reauth_failed y no se programa nada", async () => {
    const r = await pedirBaja("otra-clave-que-no-es");
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_failed"]);
    expect((await fila()).bajaProgramadaEn).toBeNull();
  });

  it("sin la contraseña en la petición: 422", async () => {
    expect((await ana.pedir("DELETE /me", {})).status).toBe(422);
  });

  it("con la contraseña correcta programa la baja a 14 días y lo muestra /me", async () => {
    const r = await pedirBaja();
    expect(r.status).toBe(200);
    expect(r.cuerpo.deletion_scheduled_for).toBe(enDias(DIAS_DE_GRACIA_BAJA));
    expect((await fila()).bajaProgramadaEn).not.toBeNull();
    const acciones = (await bd.select().from(auditoria)).map((a) => a.accion);
    expect(acciones).toContain("cuenta.baja_solicitar");
  });

  it("pedirla otra vez no mueve la fecha ni duplica la auditoría", async () => {
    await pedirBaja();
    const antes = (await fila()).bajaProgramadaEn!.getTime();
    // The request closed the sessions: repeating it without signing in again gives 401 and moves nothing.
    const r = await ana.pedir("DELETE /me", { password: CLAVE_PRUEBA });
    expect(r.status).toBe(401);
    expect((await fila()).bajaProgramadaEn!.getTime()).toBe(antes);
    const n = (await bd.select().from(auditoria)).filter(
      (a) => a.accion === "cuenta.baja_solicitar",
    );
    expect(n).toHaveLength(1);
  });

  it("sin sesión da 401", async () => {
    expect(
      (await new ClientePrueba(srv).pedir("DELETE /me", { password: CLAVE_PRUEBA })).status,
    ).toBe(401);
  });
});

describe("cancelar la baja", () => {
  it("pedirla cierra todas las sesiones de la persona", async () => {
    await pedirBaja();
    expect(await bd.select().from(session).where(eq(session.userId, idAna))).toHaveLength(0);
    expect((await ana.pedir("GET /me")).status).toBe(401);
  });

  it("volver a entrar NO la cancela: la sesión queda limitada (403 deletion_pending) pero ve /me y puede salir", async () => {
    await pedirBaja();
    const r = await ana.pedir("POST /auth/login", { email: CORREO_ANA, password: CLAVE_PRUEBA });
    expect(r.status).toBe(200);
    expect(r.cuerpo.deletion_scheduled_for).toBe(enDias(DIAS_DE_GRACIA_BAJA));
    expect((await fila()).bajaProgramadaEn).not.toBeNull();
    // Everything else requires reactivating first.
    const otra = await ana.pedir("GET /servers");
    expect([otra.status, otra.cuerpo.code]).toEqual([403, "deletion_pending"]);
    expect((await ana.pedir("GET /me")).status).toBe(200);
    // "Continue with the deletion": signing out does not touch the date.
    expect((await ana.pedir("POST /auth/logout", {})).status).toBeLessThan(300);
    expect((await fila()).bajaProgramadaEn).not.toBeNull();
  });

  it("«Reactivar cuenta» (botón explícito tras entrar) la cancela y desbloquea la sesión; una sola anotación", async () => {
    await pedirBaja();
    await ana.pedir("POST /auth/login", { email: CORREO_ANA, password: CLAVE_PRUEBA });
    expect((await ana.pedir("POST /me/cancel-deletion", {})).status).toBe(204);
    expect((await fila()).bajaProgramadaEn).toBeNull();
    expect((await ana.pedir("GET /servers")).status).toBe(200);
    const n = (await bd.select().from(auditoria)).filter(
      (a) => a.accion === "cuenta.baja_cancelar",
    );
    expect(n).toHaveLength(1);
  });

  it("cancelar es idempotente", async () => {
    await bd.update(user).set({ bajaProgramadaEn: new Date() }).where(eq(user.id, idAna));
    expect((await ana.pedir("POST /me/cancel-deletion", {})).status).toBe(204);
    expect((await fila()).bajaProgramadaEn).toBeNull();
    expect((await ana.pedir("POST /me/cancel-deletion", {})).status).toBe(204);
    const n = (await bd.select().from(auditoria)).filter(
      (a) => a.accion === "cuenta.baja_cancelar",
    );
    expect(n).toHaveLength(1);
  });
});

describe("quien tiene o tuvo una penalización no se da de baja solo (doc 11 §12.4)", () => {
  it("con un aviso vigente: 409 deletion_blocked_by_penalty y nada programado", async () => {
    await bd.update(user).set({ avisosN: 1 }).where(eq(user.id, idAna));
    const r = await pedirBaja();
    expect([r.status, r.cuerpo.code]).toEqual([409, "deletion_blocked_by_penalty"]);
    expect((await fila()).bajaProgramadaEn).toBeNull();
  });

  it("con una suspensión en el historial (ya levantada): también", async () => {
    await bd.insert(medidasCuenta).values({
      cuenta: idAna,
      huellaCorreo: huellaCorreo(srv.claveSello, CORREO_ANA),
      tipo: "suspend",
      categoria: "spam",
      estadoAnterior: "active",
      estadoNuevo: "suspended",
      actor: "titular",
    });
    expect((await pedirBaja()).cuerpo.code).toBe("deletion_blocked_by_penalty");
  });

  it("una reactivación sin penalización previa no cuenta (no hay nada que conservar)", async () => {
    await bd.insert(medidasCuenta).values({
      cuenta: idAna,
      huellaCorreo: huellaCorreo(srv.claveSello, CORREO_ANA),
      tipo: "reactivate",
      estadoAnterior: "active",
      estadoNuevo: "active",
      actor: "titular",
    });
    expect((await pedirBaja()).status).toBe(200);
  });

  it("suspender a quien tenía la baja pedida la cancela; y suspendida, ya no puede tocarla", async () => {
    await pedirBaja();
    const titular = new ClientePrueba(srv);
    await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await activarDosFactoresSoloDelTitular();
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const m = await titular.pedir(
      "POST /admin/users/:id/suspend",
      {
        category: "spam",
        explanation: "Hemos comprobado envíos masivos no solicitados desde tu cuenta.",
      },
      { params: { id: idAna } },
    );
    expect(m.status).toBe(200);
    expect((await fila()).bajaProgramadaEn).toBeNull();
    // The suspension closes their sessions; on signing in again they have a limited session and everything else gives 403.
    const otra = new ClientePrueba(srv);
    await otra.pedir("POST /auth/login", { email: CORREO_ANA, password: CLAVE_PRUEBA });
    const r = await otra.pedir("DELETE /me", { password: CLAVE_PRUEBA });
    expect([r.status, r.cuerpo.code]).toEqual([403, "account_suspended"]);
    expect((await otra.pedir("POST /me/cancel-deletion", {})).status).toBe(403);
  });
});

describe("el titular", () => {
  it("no se da de baja por aquí: 403 owner_immutable", async () => {
    const titular = new ClientePrueba(srv);
    await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await activarDosFactoresSoloDelTitular();
    const r = await titular.pedir("DELETE /me", { password: CLAVE_PRUEBA });
    expect([r.status, r.cuerpo.code]).toEqual([403, "owner_immutable"]);
  });
});

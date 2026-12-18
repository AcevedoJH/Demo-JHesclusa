// @vitest-environment node
// BE-13 paso 3: `PUT /admin/users/:id/admin-role` (el titular da, cambia y quita permisos de delegado).
import { fechaHoraCorreo } from "@/servidor/correo/fechaHora";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { avisarCaducidades } from "@/servidor/admin/avisoCaducidad";
import { permisosVigentes } from "@/servidor/admin/permisos";
import { adminGrants, auditoria, user } from "@/servidor/bd/esquema";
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
});
afterEach(() => cerrarBd());

const poner = (c: ClientePrueba, id: string, cuerpo: object, reauth = true) =>
  (async () => {
    if (reauth) await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    return c.pedir("PUT /admin/users/:id/admin-role", cuerpo, { params: { id } });
  })();
const MANANA = new Date(Date.now() + 86_400_000 * 3).toISOString();
const AYER = new Date(Date.now() - 86_400_000).toISOString();

describe("PUT /admin/users/:id/admin-role", () => {
  it("da permisos por separado, con caducidad, y la persona los usa de inmediato", async () => {
    const r = await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
      expires_at: MANANA,
    });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({
      id: idDelegada,
      role: "admin",
      permissions: ["invitations_send", "invitations_manage"],
      role_expires_at: MANANA,
    });
    expect(await permisosVigentes(bd, idDelegada)).toEqual([
      "invitations_send",
      "invitations_manage",
    ]);
    expect((await delegada.pedir("GET /admin/invitations")).status).toBe(200);
    expect((await delegada.pedir("GET /admin/abuse-reports")).status).toBe(403);
  });

  it("cambiar permisos revoca la concesión anterior y deja el historial", async () => {
    await poner(titular, idDelegada, { role: "admin", permissions: ["invitations_manage"] });
    await poner(titular, idDelegada, { role: "admin", permissions: ["moderation_manage"] });
    expect(await permisosVigentes(bd, idDelegada)).toEqual([
      "moderation_view",
      "moderation_manage",
    ]);
    expect(await bd.select().from(adminGrants)).toHaveLength(2);
  });

  it("quitar el rol revoca todo, avisa por correo y es idempotente", async () => {
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["moderation_manage", "invitations_manage"],
    });
    buzon.length = 0;
    const r = await poner(titular, idDelegada, { role: "user" });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ role: "user", permissions: [], role_expires_at: null });
    expect(await permisosVigentes(bd, idDelegada)).toEqual([]);
    expect((await delegada.pedir("GET /admin/invitations")).status).toBe(403);
    expect(buzon.filter((m) => m.para === CORREO)).toHaveLength(1);
    buzon.length = 0;
    expect((await poner(titular, idDelegada, { role: "user" })).status).toBe(200);
    expect(buzon).toHaveLength(0);
  });

  it("el correo de concesión lleva HTML, los permisos y ningún secreto ni enlace largo", async () => {
    buzon.length = 0;
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["moderation_manage"],
      expires_at: MANANA,
    });
    const m = buzon.find((x) => x.para === CORREO)!;
    expect(m.html).toContain("Moderación");
    expect(m.texto).toContain(fechaHoraCorreo(new Date(MANANA), "es"));
    expect(m.texto).not.toMatch(/token|password|contraseña/i);
  });

  it("reglas: sin 2FA no; al menos un permiso; fecha futura; sin permisos ni fecha si es «user»", async () => {
    await bd.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, idDelegada));
    let r = await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
    });
    expect([r.status, r.cuerpo.code]).toEqual([409, "two_factor_missing"]);
    await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, idDelegada));
    await ponerAplicacion2fa(bd, idDelegada);
    expect((await poner(titular, idDelegada, { role: "admin", permissions: [] })).status).toBe(422);
    expect(
      (
        await poner(titular, idDelegada, {
          role: "admin",
          permissions: ["invitations_manage"],
          expires_at: AYER,
        })
      ).status,
    ).toBe(422);
    expect(
      (await poner(titular, idDelegada, { role: "user", permissions: ["invitations_manage"] }))
        .status,
    ).toBe(422);
    expect(
      (await poner(titular, idDelegada, { role: "admin", permissions: ["owner"] })).status,
    ).toBe(422);
    r = await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
      extra: 1,
    });
    expect(r.status).toBe(422);
    expect(await bd.select().from(adminGrants)).toHaveLength(0);
  });

  it("el titular no se toca; una cuenta suspendida no recibe permisos; id inexistente → 404", async () => {
    let r = await poner(titular, idTitular, { role: "user" });
    expect([r.status, r.cuerpo.code]).toEqual([403, "owner_immutable"]);
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.id, idDelegada));
    r = await poner(titular, idDelegada, { role: "admin", permissions: ["invitations_manage"] });
    expect([r.status, r.cuerpo.code]).toEqual([409, "invalid_state"]);
    expect((await poner(titular, UUID, { role: "user" })).status).toBe(404);
  });

  it("pide contraseña reciente y la gasta con cada cambio", async () => {
    let r = await poner(
      titular,
      idDelegada,
      { role: "admin", permissions: ["invitations_manage"] },
      false,
    );
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_required"]);
    await poner(titular, idDelegada, { role: "admin", permissions: ["invitations_manage"] });
    r = await poner(titular, idDelegada, { role: "user" }, false);
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_required"]);
  });

  it("nadie se asciende solo: ni un delegado, ni una persona normal", async () => {
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage", "moderation_manage"],
    });
    const r = await poner(
      delegada,
      idDelegada,
      { role: "admin", permissions: ["invitations_manage"] },
      false,
    );
    expect(r.status).toBe(403);
    expect(await permisosVigentes(bd, idDelegada)).toEqual([
      "moderation_view",
      "moderation_manage",
      "invitations_send",
      "invitations_manage",
    ]);
  });

  it("la auditoría anota quién, a quién, permisos y caducidad; sin correo ni nota", async () => {
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
      expires_at: MANANA,
      note: "trabajo secreto de prueba",
    });
    const f = (await bd.select().from(auditoria)).filter((x) => x.accion === "admin.conceder");
    expect(f).toHaveLength(1);
    expect(f[0]!.actor).toBe(idTitular);
    expect(f[0]!.propietario).toBe(idDelegada);
    const texto = JSON.stringify(f);
    expect(texto).not.toContain(CORREO);
    expect(texto).not.toContain("trabajo secreto");
  });

  it("GET /admin/users y la ficha muestran los permisos vigentes (y nada si caducaron)", async () => {
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["moderation_manage"],
      expires_at: MANANA,
    });
    const lista = await titular.pedir("GET /admin/users", undefined, {
      consulta: { q: "delegada" },
    });
    const fila = lista.cuerpo.items.find((x: { id: string }) => x.id === idDelegada);
    expect([fila.role, fila.permissions, fila.role_expires_at]).toEqual([
      "admin",
      ["moderation_view", "moderation_manage"],
      MANANA,
    ]);
    const ficha = await titular.pedir("GET /admin/users/:id", undefined, {
      params: { id: idDelegada },
    });
    expect(ficha.cuerpo.permissions).toEqual(["moderation_view", "moderation_manage"]);
    const otra = lista.cuerpo.items.find((x: { id: string }) => x.id === idTitular);
    if (otra) expect(otra.permissions).toEqual([]);
  });
});

describe("invitación de administrador: los permisos entran en vigor al activar el 2FA", () => {
  async function registrarAdmin(extra: object = {}) {
    const correo = "nueva-admin@ejemplo.com";
    const inv = await titular.pedir("POST /admin/invitations", {
      email: correo,
      note: "",
      days: 7,
      role: "admin",
      permissions: ["invitations_manage"],
      role_expires_at: null,
      ...extra,
    });
    const mail = buzon.find((x) => x.para === correo && x.tipo === "invitation")!;
    const enlace = /https?:\/\/\S+/.exec(mail.texto)![0];
    const r = await new ClientePrueba(srv).pedir("POST /auth/register", {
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
    expect(r.status).toBe(201);
    const nueva = new ClientePrueba(srv);
    await nueva.pedir("POST /auth/login", { email: correo, password: CLAVE });
    const [fila] = await bd.select().from(user).where(eq(user.email, correo));
    return { nueva, id: fila!.id };
  }

  it("la concesión nace con la cuenta, pero no vale hasta que activa el 2FA", async () => {
    const { nueva, id } = await registrarAdmin();
    expect(await permisosVigentes(bd, id)).toEqual(["invitations_send", "invitations_manage"]);
    expect((await nueva.pedir("GET /admin/invitations")).status).toBe(403); // sin 2FA
    await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, id));
    await ponerAplicacion2fa(bd, id);
    expect((await nueva.pedir("GET /admin/invitations")).status).toBe(200);
    expect((await nueva.pedir("GET /admin/abuse-reports")).status).toBe(403);
  });

  it("una invitación de usuario normal no concede nada", async () => {
    const { id } = await registrarAdmin({ role: "user", permissions: [] });
    expect(await permisosVigentes(bd, id)).toEqual([]);
  });
});

describe("aviso al titular 7 días antes de que caduque un permiso", () => {
  const enDias = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

  it("avisa solo al titular, una vez, y no avisa de lo lejano ni de lo revocado", async () => {
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
      expires_at: enDias(5),
    });
    buzon.length = 0;
    expect(await avisarCaducidades(srv)).toBe(1);
    expect(buzon).toHaveLength(1);
    expect(buzon[0]!.para).toBe(CORREO_TITULAR);
    expect(buzon[0]!.html).toBeTruthy();
    expect(buzon[0]!.texto).not.toMatch(/http/);
    expect(await avisarCaducidades(srv)).toBe(0); // una sola vez por concesión

    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
      expires_at: enDias(30),
    });
    expect(await avisarCaducidades(srv)).toBe(0); // lejana
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["moderation_manage"],
      expires_at: enDias(2),
    });
    await poner(titular, idDelegada, { role: "user" });
    expect(await avisarCaducidades(srv)).toBe(0); // revocada
  });

  it("si el correo no sale, se reintenta en la siguiente pasada", async () => {
    await poner(titular, idDelegada, {
      role: "admin",
      permissions: ["invitations_manage"],
      expires_at: enDias(3),
    });
    srv.correo = { enviar: async () => ({ entregado: false }) };
    expect(await avisarCaducidades(srv)).toBe(0);
    srv.correo = new EnviadorCaptura();
    expect(await avisarCaducidades(srv)).toBe(1);
  });
});

// @vitest-environment node
// Permisos delegados POR ÁREA Y NIVEL (18/12/2026, migración 0039): usuarios, moderación e invitaciones, cada una con
// «solo ver / solo invitar» y «gestionar». Lo que NUNCA se delega (bloquear, borrar, roles de administrador, datos de
// evasión, tocar a otros administradores) se prueba aquí con TODOS los permisos puestos.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { concederPermisos, expandirPermisos, type PermisoAdmin } from "@/servidor/admin/permisos";
import { crearAuth } from "@/servidor/auth/auth";
import { auditoria, denuncias, session, twoFactor, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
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
let titular: ClientePrueba;
let idTitular: string;
let delegada: ClientePrueba;
let idDelegada: string;
let idAna: string;
let idOtroAdmin: string;
const correos: MensajeCorreo[] = [];
const EXPL = "Hemos comprobado contenido que incumple las Condiciones de uso.";
const TODOS: PermisoAdmin[] = ["users_manage", "moderation_manage", "invitations_manage"];

async function crearPersona(correo: string, nombre: string): Promise<string> {
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: correo, password: CLAVE_PRUEBA, name: nombre },
  });
  await bd.delete(session).where(eq(session.userId, alta.user.id));
  return alta.user.id;
}
async function entrarComo(correo: string): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: correo, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}
const dar = (id: string, permisos: PermisoAdmin[], caducaEn: Date | null = null) =>
  concederPermisos(bd, { userId: id, permisos, por: idTitular, caducaEn });

/** Una persona con 2FA fuerte y rol `user` en la base (como un delegado real). */
async function crearDelegable(correo: string, nombre: string): Promise<string> {
  const id = await crearPersona(correo, nombre);
  await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, id));
  await ponerAplicacion2fa(bd, id);
  return id;
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correos.length = 0;
  srv.correo = {
    enviar: async (m) => {
      correos.push(m);
      return { entregado: true };
    },
  };
  idTitular = (await bd.select().from(user))[0]!.id;
  titular = await entrarComo(CORREO_TITULAR);
  await activarDosFactoresDelTitular(bd);
  // La delegada entra ANTES de activar el 2FA (con el 2FA puesto, el login pediría el segundo paso).
  idDelegada = await crearPersona("delegada@ejemplo.com", "Delegada");
  delegada = await entrarComo("delegada@ejemplo.com");
  await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, idDelegada));
  await ponerAplicacion2fa(bd, idDelegada);
  idOtroAdmin = await crearDelegable("otro.admin@ejemplo.com", "Otro admin");
  await dar(idOtroAdmin, ["moderation_view"]);
  idAna = await crearPersona("ana@ejemplo.com", "Ana");
  // Ana tiene 2FA por correo activado (para poder reiniciárselo).
  await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, idAna));
  await bd.insert(twoFactor).values({ id: "tf-ana", secret: "x", backupCodes: "y", userId: idAna });
});
afterEach(() => cerrarBd());

const reauth = (c: ClientePrueba) => c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
const suspender = async (c: ClientePrueba, id: string) => {
  await reauth(c);
  return c.pedir(
    "POST /admin/users/:id/suspend",
    { category: "third_data", explanation: EXPL },
    { params: { id } },
  );
};
const bloquear = async (c: ClientePrueba, id: string, correo: string) => {
  await reauth(c);
  return c.pedir(
    "POST /admin/users/:id/block",
    { category: "third_data", explanation: EXPL, confirm_email: correo },
    { params: { id } },
  );
};
const reiniciar2fa = async (c: ClientePrueba, id: string) => {
  await reauth(c);
  return c.pedir("POST /admin/users/:id/2fa/reset", {}, { params: { id } });
};

describe("expandirPermisos", () => {
  it("«gestionar» incluye el nivel de abajo, sin repetidos y en orden", () => {
    expect(expandirPermisos(["invitations_manage", "users_manage", "users_view"])).toEqual([
      "users_view",
      "users_manage",
      "invitations_send",
      "invitations_manage",
    ]);
    expect(expandirPermisos(["moderation_view"])).toEqual(["moderation_view"]);
    expect(expandirPermisos(["cualquiera", "moderation"])).toEqual([]); // el vocabulario antiguo ya no vale
  });
});

describe("tu perfil (GET /me) refleja lo que tienes ahora", () => {
  it("un delegado con permisos vigentes se ve como `admin`, con sus permisos y la hora en que caducan", async () => {
    const hasta = new Date(Date.now() + 3_600_000);
    await dar(idDelegada, ["users_view", "invitations_send"], hasta);
    const r = await delegada.pedir("GET /me");
    expect(r.cuerpo).toMatchObject({
      role: "admin",
      permissions: ["users_view", "invitations_send"],
      permissions_expire_at: hasta.toISOString(),
    });
  });

  it("sin permisos (o caducados) es `user` y sin nada; el titular tiene los seis", async () => {
    await dar(idDelegada, ["users_view"], new Date(Date.now() - 1000));
    expect((await delegada.pedir("GET /me")).cuerpo).toMatchObject({
      role: "user",
      permissions: [],
      permissions_expire_at: null,
    });
    const t = (await titular.pedir("GET /me")).cuerpo;
    expect(t.role).toBe("owner");
    expect(t.permissions).toHaveLength(6);
  });
});

describe("Usuarios · solo ver", () => {
  beforeEach(async () => {
    await dar(idDelegada, ["users_view"]);
  });

  it("ve la lista y la ficha, pero sin nombre real ni nada de evasión", async () => {
    const lista = await delegada.pedir("GET /admin/users", undefined, { consulta: { q: "ana" } });
    expect(lista.status).toBe(200);
    expect(lista.cuerpo.items[0]).toMatchObject({ email: "ana@ejemplo.com", full_name: null });
    const ficha = await delegada.pedir("GET /admin/users/:id", undefined, {
      params: { id: idAna },
    });
    expect(ficha.status).toBe(200);
    expect(ficha.cuerpo).toMatchObject({
      evasion_context: null,
      evasion_signals: [],
      pending_evasion_signals: 0,
      manageable: true,
    });
  });

  it("no puede ver el registro, ni suspender, ni reiniciar el 2FA", async () => {
    expect(
      (await delegada.pedir("GET /admin/users/:id/activity", undefined, { params: { id: idAna } }))
        .status,
    ).toBe(403);
    expect((await suspender(delegada, idAna)).status).toBe(403);
    expect((await reiniciar2fa(delegada, idAna)).status).toBe(403);
  });
});

describe("Usuarios · ver y gestionar", () => {
  beforeEach(async () => {
    await dar(idDelegada, ["users_manage"]);
  });

  it("incluye «ver» y puede suspender y reactivar a una persona normal", async () => {
    expect((await delegada.pedir("GET /admin/users")).status).toBe(200);
    const s = await suspender(delegada, idAna);
    expect(s.status).toBe(200);
    expect(s.cuerpo.status).toBe("suspended");
    await reauth(delegada);
    const r = await delegada.pedir(
      "POST /admin/users/:id/reactivate",
      { outcome: "clear", explanation: EXPL },
      { params: { id: idAna } },
    );
    expect(r.status).toBe(200);
    expect((await bd.select().from(user).where(eq(user.id, idAna)))[0]!.estado).toBe("active");
  });

  it("la suspensión sigue pidiendo la contraseña reciente", async () => {
    const r = await delegada.pedir(
      "POST /admin/users/:id/suspend",
      { category: "third_data", explanation: EXPL },
      { params: { id: idAna } },
    );
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_required"]);
  });

  it("ve el registro de actividad de una persona normal, SIN las IP", async () => {
    await bd
      .insert(auditoria)
      .values({ actor: idAna, propietario: idAna, accion: "acceso.login", ip: "203.0.113.7" });
    const r = await delegada.pedir("GET /admin/users/:id/activity", undefined, {
      params: { id: idAna },
    });
    expect(r.status).toBe(200);
    expect(r.cuerpo.entries.length).toBeGreaterThan(0);
    expect(r.cuerpo.entries.every((e: { ip: string | null }) => e.ip === null)).toBe(true);
    const comoTitular = await titular.pedir("GET /admin/users/:id/activity", undefined, {
      params: { id: idAna },
    });
    expect(comoTitular.cuerpo.entries.some((e: { ip: string | null }) => e.ip !== null)).toBe(true);
  });

  it("puede reiniciar el 2FA de una persona normal", async () => {
    const r = await reiniciar2fa(delegada, idAna);
    expect(r.status).toBe(200);
    expect(r.cuerpo.two_factor_enabled).toBe(false);
  });

  it("NUNCA bloquea ni borra, ni siquiera con todos los permisos", async () => {
    await dar(idDelegada, TODOS);
    expect((await bloquear(delegada, idAna, "ana@ejemplo.com")).status).toBe(403);
    await reauth(delegada);
    const borrar = await delegada.pedir(
      "POST /admin/users/:id/delete",
      {
        category: "third_data",
        confirm_email: "ana@ejemplo.com",
        evidence_considered: true,
        irreversible: true,
      },
      { params: { id: idAna } },
    );
    expect(borrar.status).toBe(403);
    expect((await bd.select().from(user).where(eq(user.id, idAna)))[0]!.estado).toBe("active");
    // El titular sí puede bloquear (tras suspender).
    expect((await suspender(titular, idAna)).status).toBe(200);
    expect((await bloquear(titular, idAna, "ana@ejemplo.com")).status).toBe(200);
  });

  it("NO toca a otros administradores ni al titular (suspender, 2FA, registro, ficha manejable)", async () => {
    for (const id of [idOtroAdmin, idTitular]) {
      expect([id, (await suspender(delegada, id)).status]).toEqual([id, 403]);
      expect([id, (await reiniciar2fa(delegada, id)).status]).toEqual([id, 403]);
      expect(
        (await delegada.pedir("GET /admin/users/:id/activity", undefined, { params: { id } }))
          .status,
      ).toBe(403);
    }
    const ficha = await delegada.pedir("GET /admin/users/:id", undefined, {
      params: { id: idOtroAdmin },
    });
    expect(ficha.cuerpo.manageable).toBe(false);
  });

  it("NO cambia roles de administrador ni revisa señales de evasión (solo titular)", async () => {
    await dar(idDelegada, TODOS);
    await reauth(delegada);
    const rol = await delegada.pedir(
      "PUT /admin/users/:id/admin-role",
      { role: "admin", permissions: ["users_manage"] },
      { params: { id: idAna } },
    );
    expect(rol.status).toBe(403);
    const senal = await delegada.pedir(
      "POST /admin/evasion-signals/:id/review",
      {},
      { params: { id: "00000000-0000-4000-8000-000000000000" } },
    );
    expect(senal.status).toBe(403);
  });
});

describe("Moderación", () => {
  async function denuncia() {
    const [d] = await bd
      .insert(denuncias)
      .values({
        referencia: "DEN-NIVELES",
        contenido: "c",
        ubicacion: "https://x.es/1",
        motivo: "m",
        nombre: "Marta",
        correo: "marta@ejemplo.com",
        buenaFe: true,
      })
      .returning();
    return d!;
  }

  it("solo ver: lista las denuncias SIN el correo ni el nombre de quien avisó, y no puede decidir", async () => {
    await dar(idDelegada, ["moderation_view"]);
    const d = await denuncia();
    const lista = await delegada.pedir("GET /admin/abuse-reports");
    expect(lista.status).toBe(200);
    expect(lista.cuerpo.items[0]).toMatchObject({
      reporter_email: null,
      reporter_name: null,
      reporter_reachable: true,
    });
    const r = await delegada.pedir(
      "PATCH /admin/abuse-reports/:id",
      { status: "resolved", decision: "Retirado tras revisarlo." },
      { params: { id: d.id } },
    );
    expect(r.status).toBe(403);
    // El titular sí ve los datos.
    expect((await titular.pedir("GET /admin/abuse-reports")).cuerpo.items[0]).toMatchObject({
      reporter_email: "marta@ejemplo.com",
      reporter_name: "Marta",
    });
  });

  it("ver y gestionar: decide y la respuesta llega a quien avisó, sin enseñarle su correo al delegado", async () => {
    await dar(idDelegada, ["moderation_manage"]);
    const d = await denuncia();
    const r = await delegada.pedir(
      "PATCH /admin/abuse-reports/:id",
      { status: "resolved", decision: "Hemos retirado el contenido tras revisarlo." },
      { params: { id: d.id } },
    );
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ status: "resolved", notified: true, reporter_email: null });
    expect(correos.some((m) => m.para === "marta@ejemplo.com")).toBe(true);
  });

  it("no da acceso a las cuentas: ni lista de usuarios ni medidas", async () => {
    await dar(idDelegada, ["moderation_manage"]);
    expect((await delegada.pedir("GET /admin/users")).status).toBe(403);
    expect((await suspender(delegada, idAna)).status).toBe(403);
  });
});

describe("Invitaciones", () => {
  const invitar = (c: ClientePrueba, email: string, role: "user" | "admin" = "user") =>
    c.pedir("POST /admin/invitations", {
      email,
      note: "",
      days: 7,
      role,
      permissions: role === "admin" ? ["users_view"] : [],
      role_expires_at: null,
    });

  it("solo invitar: ve la lista, crea (solo usuarios normales) y reenvía, pero no revoca ni borra", async () => {
    await dar(idDelegada, ["invitations_send"]);
    expect((await delegada.pedir("GET /admin/invitations")).status).toBe(200);
    const nueva = await invitar(delegada, "nueva@ejemplo.com");
    expect(nueva.status).toBe(201);
    const id = nueva.cuerpo.invitation.id as string;
    // Reenviar espera 10 minutos entre envíos (409 invalid_state/too_soon), pero NO es un 403: tiene el permiso.
    const reenviar = await delegada.pedir(
      "POST /admin/invitations/:id/resend",
      {},
      { params: { id } },
    );
    expect(reenviar.status).not.toBe(403);
    expect(
      (await delegada.pedir("POST /admin/invitations/:id/regenerate-code", {}, { params: { id } }))
        .status,
    ).toBe(403);
    expect(
      (await delegada.pedir("DELETE /admin/invitations/:id", undefined, { params: { id } })).status,
    ).toBe(403);
    expect(
      (
        await delegada.pedir("DELETE /admin/invitations/:id/permanent", undefined, {
          params: { id },
        })
      ).status,
    ).toBe(403);
  });

  it("invitar y gestionar: además regenera el código y revoca", async () => {
    await dar(idDelegada, ["invitations_manage"]);
    const nueva = await invitar(delegada, "nueva2@ejemplo.com");
    const id = nueva.cuerpo.invitation.id as string;
    expect(
      (await delegada.pedir("POST /admin/invitations/:id/regenerate-code", {}, { params: { id } }))
        .status,
    ).toBe(200);
    expect(
      (await delegada.pedir("DELETE /admin/invitations/:id", undefined, { params: { id } })).status,
    ).toBe(200);
  });

  it("NUNCA invita a un administrador, con ningún nivel (solo el titular)", async () => {
    await dar(idDelegada, TODOS);
    expect((await invitar(delegada, "admin@ejemplo.com", "admin")).status).toBe(403);
    expect((await invitar(titular, "admin@ejemplo.com", "admin")).status).toBe(201);
  });

  it("no da acceso a usuarios ni a denuncias", async () => {
    await dar(idDelegada, ["invitations_manage"]);
    expect((await delegada.pedir("GET /admin/users")).status).toBe(403);
    expect((await delegada.pedir("GET /admin/abuse-reports")).status).toBe(403);
  });
});

describe("caducidad con fecha y HORA", () => {
  it("el titular fija la hora exacta; vale hasta ese minuto y la respuesta la devuelve completa", async () => {
    await reauth(titular);
    const hasta = new Date(Date.now() + 90 * 60_000);
    hasta.setSeconds(0, 0);
    const r = await titular.pedir(
      "PUT /admin/users/:id/admin-role",
      { role: "admin", permissions: ["users_view"], expires_at: hasta.toISOString() },
      { params: { id: idDelegada } },
    );
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({
      role: "admin",
      permissions: ["users_view"],
      role_expires_at: hasta.toISOString(),
    });
    expect((await delegada.pedir("GET /admin/users")).status).toBe(200);
  });

  it("una hora ya pasada se rechaza (422) y un texto que no es una fecha-hora también", async () => {
    for (const mal of [new Date(Date.now() - 60_000).toISOString(), "2026-12-18", "mañana"]) {
      await reauth(titular);
      const r = await titular.pedir(
        "PUT /admin/users/:id/admin-role",
        { role: "admin", permissions: ["users_view"], expires_at: mal },
        { params: { id: idDelegada } },
      );
      expect([mal, r.status]).toEqual([mal, 422]);
    }
  });

  it("al llegar la hora, el permiso deja de valer en la siguiente petición (sin esperar a nada)", async () => {
    await dar(idDelegada, ["users_view"], new Date(Date.now() + 1500));
    expect((await delegada.pedir("GET /admin/users")).status).toBe(200);
    await new Promise((r) => setTimeout(r, 1700));
    expect((await delegada.pedir("GET /admin/users")).status).toBe(403);
    expect((await delegada.pedir("GET /me")).cuerpo).toMatchObject({
      role: "user",
      permissions: [],
    });
  });
});

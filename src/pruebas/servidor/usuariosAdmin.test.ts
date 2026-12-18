// @vitest-environment node
// BE-16 b2: listado y ficha de usuarios para el TITULAR (la base de la sección «Medidas»).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { medidasCuenta, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { sinTildes } from "@/servidor/http/manejadoresUsuarios";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
  ponerAplicacion2fa,
} from "./ayudasHttp";
import { SECRETO_PRUEBA } from "./ayudasAuth";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;

/** Crea una persona con contraseña (como lo haría el registro) y le quita la sesión que abre el alta. */
async function crearPersona(
  correo: string,
  nombre: string,
  extra: Partial<typeof user.$inferInsert> = {},
): Promise<string> {
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: correo, password: CLAVE_PRUEBA, name: nombre },
  });
  if (Object.keys(extra).length) await bd.update(user).set(extra).where(eq(user.id, alta.user.id));
  await bd.delete(session).where(eq(session.userId, alta.user.id));
  return alta.user.id;
}

async function entrarComo(correo: string): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  const r = await c.pedir("POST /auth/login", { email: correo, password: CLAVE_PRUEBA });
  expect(r.status).toBe(200);
  return c;
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = await entrarComo(CORREO_TITULAR);
  await activarDosFactoresDelTitular(bd);
});
afterEach(() => cerrarBd());

const listar = (consulta?: Record<string, string>) =>
  titular.pedir("GET /admin/users", undefined, { consulta });

describe("quién puede verlo", () => {
  it("sin sesión: 401", async () => {
    const r = await new ClientePrueba(srv).pedir("GET /admin/users");
    expect(r.status).toBe(401);
  });

  it("una persona normal: 403 (en el listado y en la ficha)", async () => {
    const id = await crearPersona("ana@ejemplo.com", "Ana");
    const ana = await entrarComo("ana@ejemplo.com");
    expect((await ana.pedir("GET /admin/users")).status).toBe(403);
    expect((await ana.pedir("GET /admin/users/:id", undefined, { params: { id } })).status).toBe(
      403,
    );
  });

  it("un delegado de moderación o invitaciones TAMBIÉN: 403 (solo el titular)", async () => {
    const id = await crearPersona("deleg@ejemplo.com", "Deleg");
    const deleg = await entrarComo("deleg@ejemplo.com");
    // El 2FA y el rol se ponen DESPUÉS de entrar (con el 2FA activo el login pediría un segundo paso).
    await bd.update(user).set({ rol: "admin", twoFactorEnabled: true }).where(eq(user.id, id));
    await ponerAplicacion2fa(bd, id);
    expect((await deleg.pedir("GET /admin/users")).status).toBe(403);
  });

  it("el titular sin 2FA: 403 two_factor_missing", async () => {
    await bd.update(user).set({ twoFactorEnabled: false }).where(eq(user.rol, "owner"));
    const r = await listar();
    expect([r.status, r.cuerpo.code]).toEqual([403, "two_factor_missing"]);
  });
});

describe("listado", () => {
  it("por orden alfabético, con lo justo y SIN secretos", async () => {
    await crearPersona("zoe@ejemplo.com", "Zoe");
    await crearPersona("ana@ejemplo.com", "ana"); // minúscula a propósito: el orden no distingue mayúsculas
    const r = await listar();
    expect(r.status).toBe(200);
    expect(r.cuerpo.items.map((u: { name: string }) => u.name)).toEqual(["ana", "Titular", "Zoe"]);
    expect(r.cuerpo.next_cursor).toBeNull();
    const ana = r.cuerpo.items[0];
    expect(Object.keys(ana).sort()).toEqual(
      [
        "email",
        "full_name",
        "id",
        "joined_at",
        "last_seen_at",
        "name",
        "pending_evasion_signals",
        "permissions",
        "role",
        "role_expires_at",
        "status",
        "two_factor_enabled",
        "two_factor_method",
        "warnings",
      ].sort(),
    );
    expect(ana).toMatchObject({ role: "user", status: "active", warnings: 0, last_seen_at: null });
    // Nada de hashes, tokens ni contraseñas en ninguna parte de la respuesta.
    expect(JSON.stringify(r.cuerpo)).not.toMatch(/password|hash|token|secret/i);
  });

  it("distingue el método del 2FA: aplicación (totp), código por correo (email) o ninguno", async () => {
    const idApp = await crearPersona("app@ejemplo.com", "App", { twoFactorEnabled: true });
    await ponerAplicacion2fa(bd, idApp);
    await crearPersona("correo@ejemplo.com", "Correo", { twoFactorEnabled: true }); // activado, sin clave de aplicación
    await crearPersona("nada@ejemplo.com", "Nada");
    const r = await listar();
    const metodo = (n: string) =>
      r.cuerpo.items.find((u: { name: string }) => u.name === n).two_factor_method;
    expect(metodo("App")).toBe("totp");
    expect(metodo("Correo")).toBe("email");
    expect(metodo("Nada")).toBeNull();
    expect(metodo("Titular")).toBe("totp"); // el titular siempre usa aplicación
  });

  it("la última conexión sale de la sesión más reciente (el titular acaba de entrar)", async () => {
    const r = await listar();
    const t = r.cuerpo.items.find((u: { role: string }) => u.role === "owner");
    expect(new Date(t.last_seen_at).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("refleja el estado de la cuenta y sus avisos", async () => {
    await crearPersona("luis@ejemplo.com", "Luis", {
      estado: "suspended",
      suspendidoEn: new Date(),
      avisosN: 2,
    });
    const r = await listar({ q: "luis" });
    expect(r.cuerpo.items).toHaveLength(1);
    expect(r.cuerpo.items[0]).toMatchObject({ status: "suspended", warnings: 2 });
  });
});

describe("buscador", () => {
  beforeEach(async () => {
    await crearPersona("maria.lopez@ejemplo.com", "María López");
    await crearPersona("pepe@otro.org", "Pepe");
    await crearPersona("a_b@ejemplo.com", "Ab");
  });
  const nombres = async (q: string) =>
    (await listar({ q })).cuerpo.items.map((u: { name: string }) => u.name);

  it("por nombre o por correo, sin distinguir mayúsculas ni tildes", async () => {
    expect(await nombres("maria")).toEqual(["María López"]);
    expect(await nombres("MARÍA")).toEqual(["María López"]);
    expect(await nombres("lopez")).toEqual(["María López"]);
    expect(await nombres("otro.org")).toEqual(["Pepe"]);
  });

  it("los comodines de SQL no son comodines: «%» y «_» se buscan tal cual", async () => {
    expect(await nombres("%")).toEqual([]);
    expect(await nombres("a_b")).toEqual(["Ab"]);
    expect(await nombres("a_")).toEqual(["Ab"]); // solo el correo a_b@…; ningún otro tiene «a_» literal
  });

  it("una inyección es solo texto: no rompe ni devuelve a todos", async () => {
    expect(await nombres("' OR 1=1 --")).toEqual([]);
  });

  it("sinTildes deja igual el texto sin tildes y quita las tildes", () => {
    expect(sinTildes("María NÚÑEZ")).toBe("maria nunez");
  });
});

describe("paginación por cursor", () => {
  it("recorre a todos sin repetir ni saltarse a nadie, aunque haya nombres iguales", async () => {
    for (let i = 0; i < 6; i++)
      await crearPersona(`p${i}@ejemplo.com`, i < 3 ? "Igual" : `Otro${i}`);
    const vistos: string[] = [];
    let cursor: string | null = null;
    let paginas = 0;
    do {
      const r = await listar({ limit: "2", ...(cursor ? { cursor } : {}) });
      expect(r.status).toBe(200);
      expect(r.cuerpo.items.length).toBeLessThanOrEqual(2);
      vistos.push(...r.cuerpo.items.map((u: { id: string }) => u.id));
      cursor = r.cuerpo.next_cursor;
      paginas++;
    } while (cursor && paginas < 10);
    expect(paginas).toBe(4); // 7 personas (6 + titular) de 2 en 2
    expect(new Set(vistos).size).toBe(7);
    expect(vistos).toHaveLength(7);
  });

  it("un cursor inventado o un límite fuera de rango: 422", async () => {
    expect((await listar({ cursor: "esto-no-es-un-cursor" })).status).toBe(422);
    expect((await listar({ limit: "0" })).status).toBe(422);
    expect((await listar({ limit: "101" })).status).toBe(422);
    expect((await listar({ q: "x".repeat(101) })).status).toBe(422);
  });
});

describe("ficha", () => {
  it("con el historial de medidas, lo más reciente primero, y la nota interna (solo el titular la ve)", async () => {
    const id = await crearPersona("ana@ejemplo.com", "Ana");
    const base = { cuenta: id, huellaCorreo: "h", actor: "t", estadoAnterior: "active" };
    await bd.insert(medidasCuenta).values({
      ...base,
      tipo: "suspend",
      categoria: "spam",
      explicacion: "Texto 1",
      notaInterna: "Nota 1",
      estadoNuevo: "suspended",
      creadaEn: new Date("2026-12-01T10:00:00Z"),
    });
    await bd.insert(medidasCuenta).values({
      ...base,
      tipo: "reactivate",
      explicacion: "Texto 2",
      estadoAnterior: "suspended",
      estadoNuevo: "active",
      avisosN: 1,
      creadaEn: new Date("2026-12-05T10:00:00Z"),
    });
    const r = await titular.pedir("GET /admin/users/:id", undefined, { params: { id } });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ id, email: "ana@ejemplo.com", is_self: false });
    expect(r.cuerpo.measures.map((m: { type: string }) => m.type)).toEqual([
      "reactivate",
      "suspend",
    ]);
    expect(r.cuerpo.measures[1]).toMatchObject({
      category: "spam",
      explanation: "Texto 1",
      internal_note: "Nota 1",
      to_status: "suspended",
    });
  });

  it("la del propio titular dice is_self; una inexistente, 404", async () => {
    const [t] = await bd.select().from(user).where(eq(user.rol, "owner"));
    const mia = await titular.pedir("GET /admin/users/:id", undefined, { params: { id: t.id } });
    expect(mia.cuerpo.is_self).toBe(true);
    const nada = await titular.pedir("GET /admin/users/:id", undefined, {
      params: { id: "no-existe" },
    });
    expect(nada.status).toBe(404);
  });
});

describe("aviso de inactividad en la ficha", () => {
  it("muestra la fecha del aviso entregado y null si no hay", async () => {
    const id = await crearPersona("ana@ejemplo.com", "Ana");
    const antes = await titular.pedir("GET /admin/users/:id", undefined, { params: { id } });
    expect(antes.cuerpo.inactivity_notice_at).toBeNull();
    await bd
      .update(user)
      .set({ avisoInactividadEn: new Date("2026-12-01T09:00:00Z") })
      .where(eq(user.id, id));
    const r = await titular.pedir("GET /admin/users/:id", undefined, { params: { id } });
    expect(r.cuerpo.inactivity_notice_at).toBe("2026-12-01T09:00:00.000Z");
  });
});

describe("registro de actividad de una cuenta (solo el titular, 2026-12-12)", () => {
  const registro = (c: ClientePrueba, id: string) =>
    c.pedir("GET /admin/users/:id/activity", undefined, { params: { id } });

  it("el titular ve los intentos fallidos y los cambios de la cuenta, y cada consulta queda anotada", async () => {
    const id = await crearPersona("ana@ejemplo.com", "Ana");
    const anonimo = new ClientePrueba(srv);
    await anonimo.pedir("POST /auth/login", {
      email: "ana@ejemplo.com",
      password: "mala-clave-larga-1",
    });
    const r = await registro(titular, id);
    expect(r.status).toBe(200);
    const fallo = r.cuerpo.entries.find(
      (e: { action: string }) => e.action === "acceso.login_fallido",
    );
    expect(fallo.actor).toBe("unknown");
    // Consultarlo deja rastro (sale en la siguiente consulta, hecha por «owner»).
    const otra = await registro(titular, id);
    expect(
      otra.cuerpo.entries.find((e: { action: string }) => e.action === "titular.ver_registro")
        .actor,
    ).toBe("owner");
  });

  it("una persona normal, ni el suyo ni el de otra: 403; sin sesión: 401; cuenta que no existe: 404", async () => {
    const id = await crearPersona("ana@ejemplo.com", "Ana");
    await crearPersona("luis@ejemplo.com", "Luis");
    const ana = await entrarComo("ana@ejemplo.com");
    expect((await registro(ana, id)).status).toBe(403);
    expect((await registro(new ClientePrueba(srv), id)).status).toBe(401);
    expect((await registro(titular, "no-existe")).status).toBe(404);
  });
});

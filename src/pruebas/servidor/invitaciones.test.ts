// @vitest-environment node
// BE-12 · a2: rutas del titular para las invitaciones (`/admin/invitations`).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import { auditoria, correosBloqueados, invitaciones, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
import { hashToken, hmacCodigo } from "@/servidor/invitaciones/credenciales";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let c: ClientePrueba;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
});
afterEach(async () => {
  await cerrarBd();
});

const cuerpo = (extra: Record<string, unknown> = {}) => ({
  email: "Nueva@Ejemplo.com",
  note: "Amiga de Marta",
  days: 7,
  role: "user",
  permissions: [],
  role_expires_at: null,
  ...extra,
});
const crear = (extra?: Record<string, unknown>) =>
  c.pedir("POST /admin/invitations", cuerpo(extra));
const params = (id: string) => ({ params: { id } });
const tokenDe = (link: string) => new URL(link).searchParams.get("i")!;

describe("el correo lleva el nombre de quien invita", () => {
  it("al crear y al reenviar, el asunto y el HTML dicen «<nombre del titular> te ha invitado»; el correo del titular no sale", async () => {
    const enviados: MensajeCorreo[] = [];
    srv.correo = {
      enviar: (m) => {
        enviados.push(m);
        return Promise.resolve({ entregado: true });
      },
    };
    const r = await crear();
    expect(r.cuerpo.delivered).toBe(true);
    await bd.update(invitaciones).set({ ultimoEnvioEn: new Date(Date.now() - 11 * 60_000) });
    await c.pedir("POST /admin/invitations/:id/resend", {}, params(r.cuerpo.invitation.id));
    expect(enviados).toHaveLength(2);
    for (const m of enviados) {
      expect(m.asunto).toBe("Titular te ha invitado a JHesclusa");
      expect(m.html).toContain("Titular te ha invitado a la beta cerrada de JHesclusa");
      expect(m.texto).not.toContain(CORREO_TITULAR);
      expect(m.html).not.toContain(CORREO_TITULAR);
    }
  });
});

describe("crear una invitación", () => {
  it("devuelve el código una sola vez y el enlace (aún no hay proveedor de correo); no guarda ninguno", async () => {
    const r = await crear();
    expect(r.status).toBe(201);
    expect(r.cuerpo.code).toMatch(/^JAH-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(r.cuerpo.delivered).toBe(false);
    expect(r.cuerpo.link).toMatch(/\/register\?i=[A-Za-z0-9_-]{43}$/);
    expect(r.cuerpo.invitation).toMatchObject({
      email: "nueva@ejemplo.com",
      note: "Amiga de Marta",
      status: "pending",
      sends: 1,
      role: "user",
    });
    const [fila] = await bd.select().from(invitaciones);
    // Solo huellas: ni el token ni el código están en la base de datos.
    expect(fila!.tokenHash).toBe(hashToken(tokenDe(r.cuerpo.link)));
    expect(fila!.codigoHmac).toBe(hmacCodigo(srv.claveSello, fila!.id, r.cuerpo.code));
    expect(JSON.stringify(fila)).not.toContain(tokenDe(r.cuerpo.link));
    expect(JSON.stringify(fila)).not.toContain(r.cuerpo.code);
  });

  it("la lista nunca trae el token ni el código y cuenta los usuarios activos", async () => {
    const r = await crear();
    const l = await c.pedir("GET /admin/invitations");
    expect(l.status).toBe(200);
    expect(l.cuerpo.invitations).toHaveLength(1);
    expect(l.cuerpo.active_users).toBe(1);
    expect(JSON.stringify(l.cuerpo)).not.toContain(r.cuerpo.code);
    expect(JSON.stringify(l.cuerpo)).not.toContain(tokenDe(r.cuerpo.link));
  });

  it("valida el cuerpo: días 1–7, correo, permisos del delegado, fecha futura, campos desconocidos", async () => {
    for (const mal of [
      { days: 0 },
      { days: 8 },
      { days: 2.5 },
      { email: "no-es-correo" },
      { role: "admin", permissions: [] },
      {
        role: "admin",
        permissions: ["moderation_manage"],
        role_expires_at: "2020-01-01T00:00:00.000Z",
      },
      { role: "admin", permissions: ["todo"] },
      { note: "x".repeat(201) },
      { note: "con\u0000nulo" },
      { sorpresa: true },
    ]) {
      const r = await crear(mal);
      expect(r.status, JSON.stringify(mal)).toBe(422);
    }
    expect(await bd.select().from(invitaciones)).toHaveLength(0);
  });

  it("un delegado se guarda con sus permisos y la caducidad de su rol", async () => {
    const r = await crear({
      role: "admin",
      permissions: ["moderation_manage"],
      role_expires_at: "2999-01-01T00:00:00.000Z",
    });
    expect(r.status).toBe(201);
    expect(r.cuerpo.invitation).toMatchObject({
      role: "admin",
      permissions: ["moderation_view", "moderation_manage"],
      role_expires_at: "2999-01-01T00:00:00.000Z",
    });
  });

  it("rechaza correo ya registrado, bloqueado (con alias) o con otra invitación viva", async () => {
    expect((await crear({ email: CORREO_TITULAR })).cuerpo.code).toBe("already_registered");
    await bd
      .insert(correosBloqueados)
      .values({ huella: huellaCorreo(srv.claveSello, "malo@gmail.com"), categoria: "fraud" });
    const bloq = await crear({ email: "m.a.l.o+2@googlemail.com" });
    expect(bloq.status).toBe(409);
    expect(bloq.cuerpo.code).toBe("email_blocked");
    expect((await crear()).status).toBe(201);
    const dup = await crear({ email: "nueva+otra@ejemplo.com" });
    expect(dup.cuerpo.code).toBe("invitation_exists");
  });

  it("tope de la beta: 10 pendientes a la vez", async () => {
    for (let i = 0; i < 10; i++)
      expect((await crear({ email: `p${i}@ejemplo.com` })).status).toBe(201);
    const once = await crear({ email: "p10@ejemplo.com" });
    expect(once.status).toBe(409);
    expect(once.cuerpo).toMatchObject({ code: "limit_reached", limit: "pending_invitations" });
  });

  it("tope de la beta: 20 usuarios activos", async () => {
    const ahora = new Date();
    await bd.insert(user).values(
      Array.from({ length: 19 }, (_, i) => ({
        id: `u${i}`,
        name: `U${i}`,
        email: `u${i}@ejemplo.com`,
        emailVerified: true,
        createdAt: ahora,
        updatedAt: ahora,
      })),
    );
    const r = await crear();
    expect(r.status).toBe(409);
    expect(r.cuerpo).toMatchObject({ code: "limit_reached", limit: "active_users" });
  });

  it("las caducadas dejan de contar como pendientes y salen como «expired»", async () => {
    const r = await crear();
    await bd
      .update(invitaciones)
      .set({ caducaEn: new Date(Date.now() - 1000) })
      .where(eq(invitaciones.id, r.cuerpo.invitation.id));
    const l = await c.pedir("GET /admin/invitations");
    expect(l.cuerpo.invitations[0].status).toBe("expired");
    expect((await crear()).status).toBe(201); // el mismo correo ya puede invitarse de nuevo
  });
});

describe("reenviar, regenerar el código y revocar", () => {
  it("reenviar: espera de 10 min, token nuevo (el anterior deja de valer) y máximo 3 reenvíos", async () => {
    const r = await crear();
    const id = r.cuerpo.invitation.id as string;
    const antes = await c.pedir("POST /admin/invitations/:id/resend", {}, params(id));
    expect(antes.status).toBe(429);
    expect(Number(antes.cabeceras.get("retry-after"))).toBeGreaterThan(0);

    let ultimoLink = r.cuerpo.link as string;
    for (let n = 1; n <= 3; n++) {
      await bd
        .update(invitaciones)
        .set({ ultimoEnvioEn: new Date(Date.now() - 11 * 60_000) })
        .where(eq(invitaciones.id, id));
      const re = await c.pedir("POST /admin/invitations/:id/resend", {}, params(id));
      expect(re.status).toBe(200);
      expect(re.cuerpo.invitation.sends).toBe(1 + n);
      expect(tokenDe(re.cuerpo.link)).not.toBe(tokenDe(ultimoLink));
      ultimoLink = re.cuerpo.link;
    }
    const [fila] = await bd.select().from(invitaciones);
    expect(fila!.tokenHash).toBe(hashToken(tokenDe(ultimoLink)));
    await bd
      .update(invitaciones)
      .set({ ultimoEnvioEn: new Date(Date.now() - 11 * 60_000) })
      .where(eq(invitaciones.id, id));
    const cuarto = await c.pedir("POST /admin/invitations/:id/resend", {}, params(id));
    expect(cuarto.status).toBe(409);
    expect(cuarto.cuerpo).toMatchObject({ code: "limit_reached", limit: "resends" });
  });

  it("regenerar: código nuevo, el anterior deja de valer y los intentos vuelven a cero", async () => {
    const r = await crear();
    const id = r.cuerpo.invitation.id as string;
    await bd.update(invitaciones).set({ intentos: 4 }).where(eq(invitaciones.id, id));
    const g = await c.pedir("POST /admin/invitations/:id/regenerate-code", {}, params(id));
    expect(g.status).toBe(200);
    expect(g.cuerpo.code).not.toBe(r.cuerpo.code);
    const [fila] = await bd.select().from(invitaciones);
    expect(fila!.intentos).toBe(0);
    expect(fila!.codigoHmac).toBe(hmacCodigo(srv.claveSello, id, g.cuerpo.code));
    expect(fila!.codigoHmac).not.toBe(hmacCodigo(srv.claveSello, id, r.cuerpo.code));
    expect(g.cuerpo).not.toHaveProperty("link"); // el enlace no cambia ni se reenvía
  });

  it("revocar: pasa a «revoked» y ya no se puede reenviar, regenerar ni revocar de nuevo", async () => {
    const r = await crear();
    const id = r.cuerpo.invitation.id as string;
    const v = await c.pedir("DELETE /admin/invitations/:id", undefined, params(id));
    expect(v.status).toBe(200);
    expect(v.cuerpo.invitation.status).toBe("revoked");
    for (const [clave, cuerpo] of [
      ["POST /admin/invitations/:id/resend", {}],
      ["POST /admin/invitations/:id/regenerate-code", {}],
      ["DELETE /admin/invitations/:id", undefined],
    ] as const) {
      const x = await c.pedir(clave, cuerpo, params(id));
      expect(x.status, clave).toBe(409);
      expect(x.cuerpo.code).toBe("invalid_state");
    }
  });

  it("borrar: una revocada desaparece (204); una pendiente da 409; deja rastro sin el correo", async () => {
    const r = await crear();
    const id = r.cuerpo.invitation.id as string;
    // Pendiente: no se puede borrar (primero se revoca).
    const pendiente = await c.pedir(
      "DELETE /admin/invitations/:id/permanent",
      undefined,
      params(id),
    );
    expect(pendiente.status).toBe(409);
    expect(pendiente.cuerpo.code).toBe("invalid_state");
    await c.pedir("DELETE /admin/invitations/:id", undefined, params(id));
    const v = await c.pedir("DELETE /admin/invitations/:id/permanent", undefined, params(id));
    expect(v.status).toBe(204);
    expect(await bd.select().from(invitaciones)).toHaveLength(0);
    // Ya no existe: 404.
    expect(
      (await c.pedir("DELETE /admin/invitations/:id/permanent", undefined, params(id))).status,
    ).toBe(404);
    const filas = (await bd.select().from(auditoria)).filter(
      (f) => f.accion === "invitacion.borrar",
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]!.referencia).toBe(id);
    expect(JSON.stringify(filas)).not.toContain("nueva@ejemplo.com");
  });

  it("borrar una USADA o bloqueada también vale: nada depende de ella (la cuenta sigue)", async () => {
    for (const estado of ["used", "locked"]) {
      const r = await crear();
      const id = r.cuerpo.invitation.id as string;
      await bd.update(invitaciones).set({ estado }).where(eq(invitaciones.id, id));
      const v = await c.pedir("DELETE /admin/invitations/:id/permanent", undefined, params(id));
      expect(v.status, estado).toBe(204);
      expect(await bd.select().from(invitaciones).where(eq(invitaciones.id, id))).toHaveLength(0);
    }
  });

  it("borrar una caducada también vale", async () => {
    const r = await crear();
    const id = r.cuerpo.invitation.id as string;
    await bd
      .update(invitaciones)
      .set({ caducaEn: new Date(Date.now() - 1000) })
      .where(eq(invitaciones.id, id));
    const v = await c.pedir("DELETE /admin/invitations/:id/permanent", undefined, params(id));
    expect(v.status).toBe(204);
  });

  it("un id inexistente o mal formado da 404", async () => {
    for (const id of ["no-es-uuid", "11111111-1111-4111-8111-111111111111"]) {
      expect((await c.pedir("DELETE /admin/invitations/:id", undefined, params(id))).status).toBe(
        404,
      );
    }
  });
});

describe("permisos y auditoría", () => {
  it("sin sesión da 401", async () => {
    const anonimo = new ClientePrueba(srv);
    expect((await anonimo.pedir("GET /admin/invitations")).status).toBe(401);
    expect((await anonimo.pedir("POST /admin/invitations", cuerpo())).status).toBe(401);
  });

  it("una persona normal (no titular) recibe 403 en todas las rutas", async () => {
    const abierta = crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      permitirAltas: true,
    });
    await abierta.api.signUpEmail({
      body: { email: "normal@ejemplo.com", password: CLAVE_PRUEBA, name: "Normal" },
    });
    const normal = new ClientePrueba(srv);
    await normal.pedir("POST /auth/login", { email: "normal@ejemplo.com", password: CLAVE_PRUEBA });
    expect((await normal.pedir("GET /admin/invitations")).status).toBe(403);
    expect((await normal.pedir("POST /admin/invitations", cuerpo())).status).toBe(403);
    expect(await bd.select().from(invitaciones)).toHaveLength(0);
  });

  it("la auditoría guarda las acciones sin el correo, el token ni el código", async () => {
    const r = await crear();
    const id = r.cuerpo.invitation.id as string;
    await c.pedir("POST /admin/invitations/:id/regenerate-code", {}, params(id));
    await c.pedir("DELETE /admin/invitations/:id", undefined, params(id));
    const filas = (await bd.select().from(auditoria)).filter((f) =>
      f.accion.startsWith("invitacion."),
    );
    expect(filas.map((f) => f.accion)).toEqual([
      "invitacion.crear",
      "invitacion.regenerar_codigo",
      "invitacion.revocar",
    ]);
    const volcado = JSON.stringify(filas);
    expect(volcado).not.toContain("nueva@ejemplo.com");
    expect(volcado).not.toContain(r.cuerpo.code);
    expect(volcado).not.toContain(tokenDe(r.cuerpo.link));
  });
});

describe("BE-16 bis · levantar el bloqueo de un correo (solo el titular)", () => {
  const bloquear = (correo = "malo@gmail.com", categoria = "fraud") =>
    bd
      .insert(correosBloqueados)
      .values({ huella: huellaCorreo(srv.claveSello, correo), categoria });
  const reauth = (password = CLAVE_PRUEBA) => c.pedir("POST /auth/reauth", { password });
  const levantar = (email = "malo@gmail.com", reason = "Era una cuenta de prueba mía") =>
    c.pedir("POST /admin/blocked-emails/unblock", { email, reason });

  it("detección: al titular el 409 le dice categoría y fecha; sin bloqueo no trae nada de eso", async () => {
    await bloquear();
    const r = await crear({ email: "malo@gmail.com" });
    expect(r.status).toBe(409);
    expect(r.cuerpo.code).toBe("email_blocked");
    expect(r.cuerpo.blocked_category).toBe("fraud");
    expect(r.cuerpo.blocked_since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Un correo que NO está bloqueado se invita sin más: no hay nada que levantar.
    const ok = await crear();
    expect(ok.status).toBe(201);
    expect(ok.cuerpo.blocked_category).toBeUndefined();
  });

  it("titular + contraseña: levanta el bloqueo (también del alias), anota la auditoría sin el correo y deja invitar", async () => {
    await bloquear();
    expect((await reauth()).status).toBe(204);
    const r = await levantar("M.A.L.O+prueba@googlemail.com");
    expect(r.status).toBe(204);
    expect(await bd.select().from(correosBloqueados)).toHaveLength(0);
    const [nota] = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "moderacion.levantar_bloqueo_correo"));
    expect(nota!.detalles).toMatchObject({
      categoria: "fraud",
      motivo: "Era una cuenta de prueba mía",
    });
    expect(JSON.stringify(nota)).not.toContain("malo");
    expect((await crear({ email: "malo@gmail.com" })).status).toBe(201);
  });

  it("la confirmación de contraseña se gasta: un segundo levantamiento la pide otra vez", async () => {
    await bloquear("uno@ejemplo.com");
    await bloquear("dos@ejemplo.com");
    await reauth();
    expect((await levantar("uno@ejemplo.com")).status).toBe(204);
    const r = await levantar("dos@ejemplo.com");
    expect(r.status).toBe(403);
    expect(r.cuerpo.code).toBe("reauth_required");
    expect(await bd.select().from(correosBloqueados)).toHaveLength(1);
  });

  it("sin confirmar la contraseña o con una incorrecta: no cambia nada", async () => {
    await bloquear();
    expect((await levantar()).cuerpo.code).toBe("reauth_required");
    expect((await reauth("no-es-la-clave")).status).toBe(403);
    expect((await levantar()).status).toBe(403);
    expect(await bd.select().from(correosBloqueados)).toHaveLength(1);
  });

  it("correo sin bloqueo → 404 y nada en la auditoría; motivo corto o largo → 422", async () => {
    await reauth();
    expect((await levantar("limpio@ejemplo.com")).status).toBe(404);
    expect(
      await bd
        .select()
        .from(auditoria)
        .where(eq(auditoria.accion, "moderacion.levantar_bloqueo_correo")),
    ).toHaveLength(0);
    await bloquear();
    expect((await levantar("malo@gmail.com", "corto")).status).toBe(422);
    expect((await levantar("malo@gmail.com", "x".repeat(501))).status).toBe(422);
    expect(await bd.select().from(correosBloqueados)).toHaveLength(1);
  });

  it("una persona sin rol de administración recibe 403", async () => {
    await bloquear();
    const abierta = crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      permitirAltas: true,
    });
    await abierta.api.signUpEmail({
      body: { email: "normal@ejemplo.com", password: CLAVE_PRUEBA, name: "Normal" },
    });
    const normal = new ClientePrueba(srv);
    await normal.pedir("POST /auth/login", { email: "normal@ejemplo.com", password: CLAVE_PRUEBA });
    await normal.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const r = await normal.pedir("POST /admin/blocked-emails/unblock", {
      email: "malo@gmail.com",
      reason: "Quiero levantarlo yo",
    });
    expect(r.status).toBe(403);
    expect(await bd.select().from(correosBloqueados)).toHaveLength(1);
  });
});

// @vitest-environment node
// Owner seeding, profile and settings — and that their responses MEET the frontend's contract (Zod).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaAjustes, EsquemaYo } from "@/datos/http/esquemas";
import { anotar } from "@/servidor/auditoria";
import { crearAuth, type Auth } from "@/servidor/auth/auth";
import { obtenerPerfil, nombreDeDispositivo } from "@/servidor/auth/perfil";
import { sembrarTitular } from "@/servidor/auth/siembra";
import { obtenerAjustes, guardarAjustes, ErrorAjustesNoValidos } from "@/servidor/ajustes/servicio";
import { ajustesUsuario, auditoria, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { CLAVE_PRUEBA, SECRETO_PRUEBA, HuchaCookies } from "./ayudasAuth";
import { crearBdPrueba } from "./bdPrueba";

let bd: Bd;
let auth: Auth;
let cerrar: () => Promise<void>;
beforeEach(async () => {
  ({ bd, cerrar } = await crearBdPrueba());
  auth = crearAuth({
    bd,
    secreto: SECRETO_PRUEBA,
    urlBase: "http://localhost:3000",
    permitirAltas: true,
  });
});
afterEach(() => cerrar());

const datos = { correo: "titular@ejemplo.com", nombre: "Titular", contrasena: CLAVE_PRUEBA };

describe("siembra del titular", () => {
  it("crea al titular con rol owner, correo verificado, sin sesión abierta y con ajustes por defecto", async () => {
    const r = await sembrarTitular(bd, auth, datos);
    expect(r.creado).toBe(true);
    const [t] = await bd.select().from(user);
    expect(t).toMatchObject({ email: "titular@ejemplo.com", rol: "owner", emailVerified: true });
    expect(await bd.select().from(session)).toHaveLength(0);
    expect(await bd.select().from(ajustesUsuario)).toHaveLength(1);
    expect((await bd.select().from(auditoria))[0].accion).toBe("titular.sembrar");
  });

  it("se puede ejecutar varias veces: la segunda no crea nada", async () => {
    await sembrarTitular(bd, auth, datos);
    expect(await sembrarTitular(bd, auth, { ...datos, correo: "otro@ejemplo.com" })).toEqual({
      creado: false,
    });
    expect(await bd.select().from(user)).toHaveLength(1);
  });

  it("rechaza una contraseña corta y no deja una cuenta a medias", async () => {
    await expect(sembrarTitular(bd, auth, { ...datos, contrasena: "corta" })).rejects.toThrow();
    expect(await bd.select().from(user)).toHaveLength(0);
  });

  it("la base de datos NO admite un segundo titular (índice único), aunque falle el código", async () => {
    await sembrarTitular(bd, auth, datos);
    await auth.api.signUpEmail({
      body: { email: "b@ejemplo.com", password: CLAVE_PRUEBA, name: "B" },
    });
    await expect(
      bd.update(user).set({ rol: "owner" }).where(eq(user.email, "b@ejemplo.com")),
    ).rejects.toThrow();
  });
});

describe("perfil (GET /me)", () => {
  it("cumple el contrato del frontend e incluye la sesión actual", async () => {
    await sembrarTitular(bd, auth, datos);
    const hucha = new HuchaCookies();
    const r = await auth.api.signInEmail({
      body: datos.correo
        ? { email: datos.correo, password: CLAVE_PRUEBA }
        : { email: "", password: "" },
      headers: new Headers({
        "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0 Safari/537.36",
      }),
      asResponse: true,
    });
    hucha.absorber(r);
    const [fila] = await bd.select().from(session);
    const [t] = await bd.select().from(user);
    const perfil = await obtenerPerfil(bd, t.id, fila.token);
    // Contract: what the server produces must pass the SAME schema the frontend validates it with.
    expect(() => EsquemaYo.parse(perfil)).not.toThrow();
    expect(perfil).toMatchObject({
      email: "titular@ejemplo.com",
      role: "owner",
      permissions: [
        "users_view",
        "users_manage",
        "moderation_view",
        "moderation_manage",
        "invitations_send",
        "invitations_manage",
      ],
      two_factor_enabled: false,
      pending_email: null,
      email_verified: true,
      deletion_scheduled_for: null,
      deletion_reason: null,
    });
    expect(perfil!.sessions).toHaveLength(1);
    expect(perfil!.sessions[0]).toMatchObject({ device: "Chrome en Linux", current: true });
  });

  it("devuelve null si la persona no existe", async () => {
    expect(await obtenerPerfil(bd, "no-existe", "x")).toBeNull();
  });

  it("reconoce el dispositivo a partir del User-Agent", () => {
    expect(nombreDeDispositivo(null)).toBe("Dispositivo desconocido");
    expect(nombreDeDispositivo("Mozilla/5.0 (Windows NT 10.0) Firefox/130.0")).toBe(
      "Firefox en Windows",
    );
    expect(nombreDeDispositivo("Mozilla/5.0 (iPhone) Safari/604.1")).toBe("Safari en iOS");
  });
});

describe("ajustes (GET/PUT /me/settings)", () => {
  async function titular() {
    await sembrarTitular(bd, auth, datos);
    return (await bd.select().from(user))[0].id;
  }

  it("por defecto: 30 días y todas las confirmaciones activas; cumple el contrato", async () => {
    const id = await titular();
    const a = await obtenerAjustes(bd, id);
    expect(() => EsquemaAjustes.parse(a)).not.toThrow();
    expect(a).toEqual({
      trash_retention_days: 30,
      notification_language: null,
      preferences: {
        notices: {
          muted_types: [],
          token_alerts: { instagram: false, gateway: false },
          email_server_down: true,
          email_server_down_servers: null,
          publication_failed_email: "instant",
        },
        display: { time_zone: "Europe/Madrid", time_format: "auto" },
        security: {
          idle_timeout_minutes: null,
          new_device_alert: true,
          password_change_sessions: "all",
        },
        pause: { active: false, until: null },
        appearance: { theme: null, language: null },
        accessibility: {
          reduce_motion: false,
          high_contrast: false,
          text_size: "normal",
          density: "comfortable",
        },
        inbox: {
          sort: "auto",
          initial_tab: "pending_approval",
          remember_server: true,
          favorite_server: null,
        },
        tokens: { gateway_expiry_days: 90, gateway_warn_days: null, instagram_valid_days: 60 },
      },
      confirmations: {
        revoke_token: true,
        revoke_invitation: true,
        trash: true,
        disconnect_server: true,
      },
    });
  });

  it("guarda solo lo que cambia y lo recuerda", async () => {
    const id = await titular();
    await guardarAjustes(bd, id, { trash_retention_days: 90 });
    const a = await guardarAjustes(bd, id, { confirmations: { revoke_token: false } });
    expect(a).toEqual({
      trash_retention_days: 90,
      notification_language: null,
      preferences: {
        notices: {
          muted_types: [],
          token_alerts: { instagram: false, gateway: false },
          email_server_down: true,
          email_server_down_servers: null,
          publication_failed_email: "instant",
        },
        display: { time_zone: "Europe/Madrid", time_format: "auto" },
        security: {
          idle_timeout_minutes: null,
          new_device_alert: true,
          password_change_sessions: "all",
        },
        pause: { active: false, until: null },
        appearance: { theme: null, language: null },
        accessibility: {
          reduce_motion: false,
          high_contrast: false,
          text_size: "normal",
          density: "comfortable",
        },
        inbox: {
          sort: "auto",
          initial_tab: "pending_approval",
          remember_server: true,
          favorite_server: null,
        },
        tokens: { gateway_expiry_days: 90, gateway_warn_days: null, instagram_valid_days: 60 },
      },
      confirmations: {
        revoke_token: false,
        revoke_invitation: true,
        trash: true,
        disconnect_server: true,
      },
    });
    expect(await obtenerAjustes(bd, id)).toEqual(a);
    // The confirmation of disconnecting a server is stored the same way (remembered with its name in the database).
    const d = await guardarAjustes(bd, id, { confirmations: { disconnect_server: false } });
    expect(d.confirmations).toMatchObject({ revoke_token: false, disconnect_server: false });
    // And it can be enabled again.
    expect(
      (await guardarAjustes(bd, id, { confirmations: { revoke_token: true } })).confirmations
        .revoke_token,
    ).toBe(true);
  });

  it("rechaza plazos no permitidos (incluido «nunca») y claves desconocidas, sin guardar nada", async () => {
    const id = await titular();
    for (const malo of [0, 1, 45, 365, -1, 1.5]) {
      await expect(guardarAjustes(bd, id, { trash_retention_days: malo })).rejects.toBeInstanceOf(
        ErrorAjustesNoValidos,
      );
    }
    await expect(
      guardarAjustes(bd, id, { confirmations: { eliminar_para_siempre: false } as never }),
    ).rejects.toBeInstanceOf(ErrorAjustesNoValidos);
    await expect(
      guardarAjustes(bd, id, { confirmations: { trash: "no" as never } }),
    ).rejects.toBeInstanceOf(ErrorAjustesNoValidos);
    expect((await obtenerAjustes(bd, id)).trash_retention_days).toBe(30);
  });

  it("preferencias de avisos: se guardan por partes, se recuerdan y no pisan lo demás", async () => {
    const id = await titular();
    await guardarAjustes(bd, id, { trash_retention_days: 60 });
    let a = await guardarAjustes(bd, id, {
      preferences: { notices: { muted_types: ["server_offline", "jobs_failed"] } },
    });
    expect(a.preferences.notices).toEqual({
      muted_types: ["server_offline", "jobs_failed"],
      token_alerts: { instagram: false, gateway: false },
      email_server_down: true,
      email_server_down_servers: null,
      publication_failed_email: "instant",
    });
    a = await guardarAjustes(bd, id, {
      preferences: { notices: { token_alerts: { instagram: true }, email_server_down: false } },
    });
    expect(a.preferences.notices).toEqual({
      muted_types: ["server_offline", "jobs_failed"],
      token_alerts: { instagram: true, gateway: false },
      email_server_down: false,
      email_server_down_servers: null,
      publication_failed_email: "instant",
    });
    a = await guardarAjustes(bd, id, {
      preferences: { notices: { publication_failed_email: "off" } },
    });
    expect(a.preferences.notices.publication_failed_email).toBe("off");
    expect(a.trash_retention_days).toBe(60);
    expect(() => EsquemaAjustes.parse(a)).not.toThrow();
    // Saving something else does not touch the preferences.
    expect((await guardarAjustes(bd, id, { trash_retention_days: 7 })).preferences).toEqual(
      a.preferences,
    );
  });

  it("fecha y hora: por defecto Madrid y formato automático; se guardan y se validan", async () => {
    const id = await titular();
    expect((await obtenerAjustes(bd, id)).preferences.display).toEqual({
      time_zone: "Europe/Madrid",
      time_format: "auto",
    });
    const a = await guardarAjustes(bd, id, {
      preferences: { display: { time_zone: "America/Mexico_City", time_format: "12h" } },
    });
    expect(a.preferences.display).toEqual({ time_zone: "America/Mexico_City", time_format: "12h" });
    // Changing only one thing touches neither the other nor the notices.
    const b = await guardarAjustes(bd, id, { preferences: { display: { time_format: "24h" } } });
    expect(b.preferences.display).toEqual({ time_zone: "America/Mexico_City", time_format: "24h" });
    expect(b.preferences.notices.email_server_down).toBe(true);
    expect(() => EsquemaAjustes.parse(b)).not.toThrow();
    for (const malo of [
      { time_zone: "Marte/Olimpo" },
      { time_zone: "../etc/passwd" },
      { time_zone: "" },
      { time_format: "13h" },
    ]) {
      await expect(
        guardarAjustes(bd, id, { preferences: { display: malo } }),
      ).rejects.toBeInstanceOf(ErrorAjustesNoValidos);
    }
    expect((await obtenerAjustes(bd, id)).preferences.display.time_zone).toBe(
      "America/Mexico_City",
    );
  });

  it("preferencias de avisos: rechaza tipos desconocidos, antelaciones no permitidas y valores que no son verdadero/falso", async () => {
    const id = await titular();
    const malos = [
      { muted_types: ["no_existe"] },
      { token_alerts: { instagram: "si" as never } },
      { token_alerts: { otro: true } as never },
      { email_server_down: "si" as never },
      { publication_failed_email: "siempre" },
    ];
    for (const n of malos) {
      await expect(guardarAjustes(bd, id, { preferences: { notices: n } })).rejects.toBeInstanceOf(
        ErrorAjustesNoValidos,
      );
    }
    expect((await obtenerAjustes(bd, id)).preferences.notices.token_alerts.instagram).toBe(false);
  });
});

describe("auditoría", () => {
  it("anotar guarda solo metadatos", async () => {
    await anotar(bd, {
      actor: "u1",
      accion: "publicacion.aprobar",
      referencia: "j-1",
      detalles: { version: 2 },
    });
    const [f] = await bd.select().from(auditoria);
    expect(f).toMatchObject({
      actor: "u1",
      accion: "publicacion.aprobar",
      referencia: "j-1",
      detalles: { version: 2 },
    });
  });
});

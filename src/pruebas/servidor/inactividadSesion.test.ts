// @vitest-environment node
// Cierre de la sesión por inactividad (punto 4 de Preferencias): lo decide el SERVIDOR con el reloj que renueva
// `POST /me/activity`; las peticiones automáticas no cuentan.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { session } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
});
afterEach(async () => {
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}
const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000);
const filaSesion = async () => (await bd.select().from(session))[0];

describe("cierre por inactividad", () => {
  it("por defecto (nunca): una sesión sin actividad reciente sigue valiendo", async () => {
    const c = await entrar();
    await bd.update(session).set({ ultimaActividad: hace(60 * 24) });
    expect((await c.pedir("GET /me/settings")).status).toBe(200);
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.security).toEqual({
      idle_timeout_minutes: null,
      new_device_alert: true,
      password_change_sessions: "all",
    });
  });

  it("se elige 15, 30, 60, 480, 720 o 1440 minutos (u «nunca»); otro valor es 422 con el campo", async () => {
    const c = await entrar();
    for (const m of [15, 30, 60, 480, 720, 1440, null]) {
      const r = await c.pedir("PUT /me/settings", {
        preferences: { security: { idle_timeout_minutes: m } },
      });
      expect([r.status, r.cuerpo.preferences.security.idle_timeout_minutes]).toEqual([200, m]);
    }
    const mala = await c.pedir("PUT /me/settings", {
      preferences: { security: { idle_timeout_minutes: 10 } },
    });
    expect([mala.status, mala.cuerpo.errors[0].field]).toEqual([
      422,
      "preferences.security.idle_timeout_minutes",
    ]);
  });

  it("activar la opción no expulsa a la persona: se empieza a contar desde ese momento", async () => {
    const c = await entrar();
    expect(await filaSesion()).toMatchObject({ ultimaActividad: null });
    await c.pedir("PUT /me/settings", { preferences: { security: { idle_timeout_minutes: 15 } } });
    expect((await c.pedir("GET /me/settings")).status).toBe(200);
    expect((await filaSesion())!.ultimaActividad).not.toBeNull();
  });

  it("pasado el plazo sin actividad: 401 y la sesión se borra; dentro del plazo, no", async () => {
    const c = await entrar();
    await c.pedir("PUT /me/settings", { preferences: { security: { idle_timeout_minutes: 15 } } });
    await bd.update(session).set({ ultimaActividad: hace(10) });
    expect((await c.pedir("GET /me/settings")).status).toBe(200);
    await bd.update(session).set({ ultimaActividad: hace(16) });
    expect((await c.pedir("GET /me/settings")).status).toBe(401);
    expect(await bd.select().from(session)).toHaveLength(0);
    expect((await c.pedir("GET /me/settings")).status).toBe(401);
  });

  it("POST /me/activity renueva el reloj (204); sin sesión es 401; y las demás peticiones NO lo renuevan", async () => {
    const c = await entrar();
    await c.pedir("PUT /me/settings", { preferences: { security: { idle_timeout_minutes: 15 } } });
    // Peticiones automáticas: no renuevan.
    await bd.update(session).set({ ultimaActividad: hace(14) });
    await c.pedir("GET /me/settings");
    const antes = (await filaSesion())!.ultimaActividad!.getTime();
    expect(Date.now() - antes).toBeGreaterThan(13 * 60_000);
    // La actividad de la persona sí.
    const r = await c.pedir("POST /me/activity");
    expect(r.status).toBe(204);
    expect(Date.now() - (await filaSesion())!.ultimaActividad!.getTime()).toBeLessThan(5000);
    expect((await new ClientePrueba(srv).pedir("POST /me/activity")).status).toBe(401);
  });

  it("también expulsa en /me (la comprobación de sesión del navegador)", async () => {
    const c = await entrar();
    await c.pedir("PUT /me/settings", { preferences: { security: { idle_timeout_minutes: 60 } } });
    await bd
      .update(session)
      .set({ ultimaActividad: hace(61) })
      .where(eq(session.userId, (await filaSesion())!.userId));
    expect((await c.pedir("GET /me")).status).toBe(401);
  });
});

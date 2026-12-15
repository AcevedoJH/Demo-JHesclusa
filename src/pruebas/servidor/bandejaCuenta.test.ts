// @vitest-environment node
// Bandeja de aprobación guardada en la cuenta (punto 8): `preferences.inbox`.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let cerrarBd: () => Promise<void>;
beforeEach(async () => {
  ({ srv, cerrar: cerrarBd } = await crearServidorPrueba());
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

describe("inbox", () => {
  it("por defecto: orden automático, abre en pendientes y recuerda el servidor; cada campo se guarda por separado", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.inbox).toEqual({
      sort: "auto",
      initial_tab: "pending_approval",
      remember_server: true,
      favorite_server: null,
    });
    const a = await c.pedir("PUT /me/settings", {
      preferences: { inbox: { initial_tab: "all", remember_server: false } },
    });
    expect(a.cuerpo.preferences.inbox).toEqual({
      sort: "auto",
      initial_tab: "all",
      remember_server: false,
      favorite_server: null,
    });
    const b = await c.pedir("PUT /me/settings", {
      preferences: { inbox: { sort: "created_asc" } },
    });
    expect(b.cuerpo.preferences.inbox).toEqual({
      sort: "created_asc",
      initial_tab: "all",
      remember_server: false,
      favorite_server: null,
    });
  });

  it("servidor favorito: se guarda, se quita con null y un valor raro es 422", async () => {
    const c = await entrar();
    const a = await c.pedir("PUT /me/settings", {
      preferences: { inbox: { favorite_server: "srv-123" } },
    });
    expect(a.cuerpo.preferences.inbox.favorite_server).toBe("srv-123");
    const b = await c.pedir("PUT /me/settings", {
      preferences: { inbox: { sort: "created_asc" } },
    });
    expect(b.cuerpo.preferences.inbox.favorite_server).toBe("srv-123"); // no tocarlo lo conserva
    const d = await c.pedir("PUT /me/settings", {
      preferences: { inbox: { favorite_server: null } },
    });
    expect(d.cuerpo.preferences.inbox.favorite_server).toBeNull();
    for (const raro of ["", "a b", "x".repeat(65), "<script>"]) {
      const r = await c.pedir("PUT /me/settings", {
        preferences: { inbox: { favorite_server: raro } },
      });
      expect(r.status).toBe(422);
    }
  });

  it("un valor desconocido es 422 con el campo (la papelera no vale como pestaña inicial)", async () => {
    const c = await entrar();
    for (const [campo, valor] of [
      ["sort", "alfabetico"],
      ["initial_tab", "trash"],
    ] as const) {
      const r = await c.pedir("PUT /me/settings", { preferences: { inbox: { [campo]: valor } } });
      expect([r.status, r.cuerpo.errors[0].field]).toEqual([422, `preferences.inbox.${campo}`]);
    }
  });
});

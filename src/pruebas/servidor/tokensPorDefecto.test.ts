// @vitest-environment node
// Caducidad por defecto de los tokens nuevos (punto 9): `preferences.tokens`.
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

describe("tokens", () => {
  it("por defecto 90 días, sin aviso y Instagram 60; `null` = no caduca; cada campo por separado", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.tokens).toEqual({
      gateway_expiry_days: 90,
      gateway_warn_days: null,
      instagram_valid_days: 60,
    });
    const a = await c.pedir("PUT /me/settings", {
      preferences: { tokens: { gateway_expiry_days: 180, gateway_warn_days: 14 } },
    });
    expect(a.cuerpo.preferences.tokens).toEqual({
      gateway_expiry_days: 180,
      gateway_warn_days: 14,
      instagram_valid_days: 60,
    });
    const b = await c.pedir("PUT /me/settings", {
      preferences: { tokens: { gateway_expiry_days: null, instagram_valid_days: 90 } },
    });
    expect(b.cuerpo.preferences.tokens).toEqual({
      gateway_expiry_days: null,
      gateway_warn_days: 14,
      instagram_valid_days: 90,
    });
    const d = await c.pedir("PUT /me/settings", {
      preferences: { tokens: { gateway_warn_days: null } },
    });
    expect(d.cuerpo.preferences.tokens.gateway_warn_days).toBeNull();
  });

  it("valores fuera de rango son 422 con el campo", async () => {
    const c = await entrar();
    for (const [campo, valor] of [
      ["gateway_expiry_days", 0],
      ["gateway_expiry_days", 3651],
      ["gateway_expiry_days", 1.5],
      ["gateway_warn_days", 5],
      ["instagram_valid_days", -1],
    ] as const) {
      const r = await c.pedir("PUT /me/settings", {
        preferences: { tokens: { [campo]: valor } },
      });
      expect([r.status, r.cuerpo.errors[0].field]).toEqual([422, `preferences.tokens.${campo}`]);
    }
  });
});

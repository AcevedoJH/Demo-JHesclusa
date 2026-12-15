// @vitest-environment node
// Accesibilidad guardada en la cuenta (punto 7): `preferences.accessibility`.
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

describe("accessibility", () => {
  it("por defecto todo normal; cada opción se guarda por separado y conserva las demás", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.accessibility).toEqual({
      reduce_motion: false,
      high_contrast: false,
      text_size: "normal",
      density: "comfortable",
    });
    const a = await c.pedir("PUT /me/settings", {
      preferences: { accessibility: { text_size: "xlarge", reduce_motion: true } },
    });
    expect(a.cuerpo.preferences.accessibility).toEqual({
      reduce_motion: true,
      high_contrast: false,
      text_size: "xlarge",
      density: "comfortable",
    });
    const b = await c.pedir("PUT /me/settings", {
      preferences: { accessibility: { density: "compact", high_contrast: true } },
    });
    expect(b.cuerpo.preferences.accessibility).toEqual({
      reduce_motion: true,
      high_contrast: true,
      text_size: "xlarge",
      density: "compact",
    });
    // Tocar otro tema de preferencias no la borra.
    const d = await c.pedir("PUT /me/settings", {
      preferences: { appearance: { theme: "dark" } },
    });
    expect(d.cuerpo.preferences.accessibility).toEqual(b.cuerpo.preferences.accessibility);
  });

  it("un valor desconocido es 422 con el campo", async () => {
    const c = await entrar();
    for (const [campo, valor] of [
      ["text_size", "enorme"],
      ["density", "apretada"],
    ] as const) {
      const r = await c.pedir("PUT /me/settings", {
        preferences: { accessibility: { [campo]: valor } },
      });
      expect([r.status, r.cuerpo.errors[0].field]).toEqual([
        422,
        `preferences.accessibility.${campo}`,
      ]);
    }
  });
});

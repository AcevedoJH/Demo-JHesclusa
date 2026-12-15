// @vitest-environment node
// Tema e idioma guardados en la cuenta (punto 6): `preferences.appearance`.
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

describe("appearance", () => {
  it("por defecto sin nada guardado; se guardan tema e idioma por separado y `null` los olvida", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.appearance).toEqual({
      theme: null,
      language: null,
    });
    const a = await c.pedir("PUT /me/settings", { preferences: { appearance: { theme: "dark" } } });
    expect(a.cuerpo.preferences.appearance).toEqual({ theme: "dark", language: null });
    const b = await c.pedir("PUT /me/settings", {
      preferences: { appearance: { language: "en" } },
    });
    expect(b.cuerpo.preferences.appearance).toEqual({ theme: "dark", language: "en" });
    const d = await c.pedir("PUT /me/settings", { preferences: { appearance: { theme: null } } });
    expect(d.cuerpo.preferences.appearance).toEqual({ theme: null, language: "en" });
  });

  it("un valor desconocido es 422 con el campo", async () => {
    const c = await entrar();
    for (const [campo, valor] of [
      ["theme", "rosa"],
      ["language", "fr"],
    ] as const) {
      const r = await c.pedir("PUT /me/settings", {
        preferences: { appearance: { [campo]: valor } },
      });
      expect([r.status, r.cuerpo.errors[0].field]).toEqual([
        422,
        `preferences.appearance.${campo}`,
      ]);
    }
  });
});

// @vitest-environment node
// Configuración del servidor: validada al arrancar, con errores claros.
import { describe, expect, it } from "vitest";
import { leerConfiguracion } from "@/servidor/configuracion";

describe("leerConfiguracion", () => {
  it("lee lo imprescindible y pone valores por defecto", () => {
    const c = leerConfiguracion({ DATABASE_URL: "postgres://u:p@h/b" });
    expect(c).toEqual({
      DATABASE_URL: "postgres://u:p@h/b",
      APP_URL: "http://localhost:3000",
      NODE_ENV: "development",
    });
  });

  it("falla con un mensaje claro si falta la base de datos", () => {
    expect(() => leerConfiguracion({})).toThrow(/DATABASE_URL/);
  });

  it("en producción exige HTTPS en APP_URL (las cookies seguras lo necesitan)", () => {
    const base = { DATABASE_URL: "x", NODE_ENV: "production" };
    expect(() => leerConfiguracion({ ...base, APP_URL: "http://panel.ejemplo.org" })).toThrow(
      /https/,
    );
    expect(leerConfiguracion({ ...base, APP_URL: "https://panel.ejemplo.org" }).NODE_ENV).toBe(
      "production",
    );
  });
});

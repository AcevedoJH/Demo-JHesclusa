// @vitest-environment node
// Configuración del servidor: validada al arrancar, con errores claros.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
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

describe("DATABASE_URL_FILE (secreto de Docker)", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "jah-conf-"));
  afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

  it("lee la cadena de conexión de un fichero (sin espacios ni saltos de línea de más)", () => {
    const ruta = join(carpeta, "url");
    writeFileSync(ruta, "postgres://u:clave@db:5432/b\n");
    expect(leerConfiguracion({ DATABASE_URL_FILE: ruta }).DATABASE_URL).toBe(
      "postgres://u:clave@db:5432/b",
    );
  });

  it("DATABASE_URL, si se da, manda sobre el fichero; un fichero que no existe da un error claro", () => {
    expect(
      leerConfiguracion({ DATABASE_URL: "directa", DATABASE_URL_FILE: "/no/existe" }).DATABASE_URL,
    ).toBe("directa");
    expect(() => leerConfiguracion({ DATABASE_URL_FILE: "/no/existe" })).toThrow(
      /DATABASE_URL_FILE/,
    );
  });
});

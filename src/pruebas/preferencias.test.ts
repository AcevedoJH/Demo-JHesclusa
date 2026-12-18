// Preferences tests (theme and language stored in the browser).
import { describe, expect, it, vi } from "vitest";
import {
  CLAVE_TEMA,
  aplicarTema,
  guardarAlmacen,
  leerAlmacen,
  normalizarIdioma,
  normalizarTema,
} from "@/lib/preferencias";

describe("normalizar", () => {
  it("acepta solo temas conocidos; lo demás es «system»", () => {
    expect(normalizarTema("dark")).toBe("dark");
    expect(normalizarTema("light")).toBe("light");
    expect(normalizarTema("rojo")).toBe("system");
    expect(normalizarTema(null)).toBe("system");
  });

  it("el idioma por defecto es español", () => {
    expect(normalizarIdioma("en")).toBe("en");
    expect(normalizarIdioma("fr")).toBe("es");
    expect(normalizarIdioma(null)).toBe("es");
  });
});

describe("aplicarTema", () => {
  it("pone y quita el atributo data-theme", () => {
    aplicarTema("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    aplicarTema("system");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
});

describe("almacenamiento", () => {
  it("guarda y lee un valor", () => {
    guardarAlmacen(CLAVE_TEMA, "dark");
    expect(leerAlmacen(CLAVE_TEMA)).toBe("dark");
  });

  it("no falla si el almacenamiento está bloqueado", () => {
    // We simulate a browser that throws an error when using localStorage.
    const espia = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    expect(leerAlmacen(CLAVE_TEMA)).toBeNull();
    espia.mockRestore();
  });
});

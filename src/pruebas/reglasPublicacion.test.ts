// Pruebas de las reglas de una publicación (las mismas que el servidor MCP).
import { describe, expect, it } from "vitest";
import { contarHashtags, validarCambios } from "@/lib/reglasPublicacion";

const AHORA = new Date("2026-11-27T10:00:00.000Z");
const enMinutos = (m: number) => new Date(AHORA.getTime() + m * 60_000).toISOString();

describe("contarHashtags", () => {
  it("cuenta palabras con # (también con acentos y números)", () => {
    expect(contarHashtags("Hola #fisioterapia #año2026 y #a_b")).toBe(3);
    expect(contarHashtags("sin etiquetas, solo # suelto")).toBe(0);
  });
});

describe("validarCambios", () => {
  it("acepta cambios válidos", () => {
    expect(
      validarCambios(
        "IMAGE",
        { texto: "Hola #a", textoAlt: "foto", publicarEn: enMinutos(60) },
        AHORA,
      ),
    ).toEqual([]);
  });

  it("rechaza más de 2200 caracteres y más de 30 hashtags", () => {
    expect(validarCambios("IMAGE", { texto: "a".repeat(2201) }, AHORA)).toHaveLength(1);
    const muchos = Array.from({ length: 31 }, (_, i) => `#t${i}`).join(" ");
    expect(validarCambios("IMAGE", { texto: muchos }, AHORA)[0]?.mensaje).toContain("30 hashtags");
  });

  it("la fecha debe estar entre 2 minutos y 75 días", () => {
    expect(validarCambios("IMAGE", { publicarEn: enMinutos(1) }, AHORA)).toHaveLength(1);
    expect(validarCambios("IMAGE", { publicarEn: enMinutos(2) }, AHORA)).toEqual([]);
    expect(
      validarCambios("IMAGE", { publicarEn: enMinutos(75 * 24 * 60 + 1) }, AHORA),
    ).toHaveLength(1);
    expect(validarCambios("IMAGE", { publicarEn: "basura" }, AHORA)).toHaveLength(1);
  });

  it("las STORIES no admiten texto y el texto alternativo solo es para imágenes", () => {
    expect(validarCambios("STORIES", { texto: "no" }, AHORA)).toHaveLength(1);
    expect(validarCambios("STORIES", { texto: "" }, AHORA)).toEqual([]);
    expect(validarCambios("REELS", { textoAlt: "no" }, AHORA)).toHaveLength(1);
  });
});

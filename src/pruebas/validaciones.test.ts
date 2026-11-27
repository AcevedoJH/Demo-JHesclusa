// Pruebas de las validaciones de formulario.
import { describe, expect, it } from "vitest";
import { claveValida, correoValido, normalizarCodigo } from "@/lib/validaciones";

describe("validaciones", () => {
  it("correoValido pide algo@algo.algo sin espacios", () => {
    expect(correoValido("ana@ejemplo.com")).toBe(true);
    expect(correoValido("  ana@ejemplo.com ")).toBe(true);
    expect(correoValido("ana@ejemplo")).toBe(false);
    expect(correoValido("ana ejemplo.com")).toBe(false);
  });

  it("claveValida exige al menos 12 caracteres", () => {
    expect(claveValida("12345678901")).toBe(false);
    expect(claveValida("123456789012")).toBe(true);
  });

  it("normalizarCodigo quita espacios y pasa a mayúsculas", () => {
    expect(normalizarCodigo("  jah-7k4q-9m2x ")).toBe("JAH-7K4Q-9M2X");
  });
});

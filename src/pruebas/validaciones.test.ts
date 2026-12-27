// Form validation tests.
import { describe, expect, it } from "vitest";
import { claveValida, correoValido, normalizarCodigo } from "@/lib/validaciones";

describe("validaciones", () => {
  it("correoValido pide algo@algo.algo sin espacios", () => {
    expect(correoValido("ana@ejemplo.com")).toBe(true);
    expect(correoValido("  ana@ejemplo.com ")).toBe(true);
    expect(correoValido("ana@ejemplo")).toBe(false);
    expect(correoValido("ana ejemplo.com")).toBe(false);
  });

  it("claveValida exige la política: 12+ caracteres con mayúscula, minúscula, número y símbolo (ADR-054)", () => {
    expect(claveValida("Ab1!Ab1!Ab1")).toBe(false); // 11 caracteres
    expect(claveValida("Ab1!Ab1!Ab1!")).toBe(true);
    expect(claveValida("123456789012")).toBe(false); // no letters or symbol
  });

  it("normalizarCodigo quita espacios y pasa a mayúsculas", () => {
    expect(normalizarCodigo("  jah-7k4q-9m2x ")).toBe("JAH-7K4Q-9M2X");
  });
});

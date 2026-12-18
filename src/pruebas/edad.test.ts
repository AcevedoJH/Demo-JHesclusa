// Age calculation tests: it is a legal rule (over 18), so the limits are tested.
import { describe, expect, it } from "vitest";
import { calcularEdad, esMayorDeEdad, hoyIso } from "@/lib/edad";

// Fixed "today" date so the tests always give the same result (10 May 2026).
const HOY = new Date(2026, 4, 10);

describe("calcularEdad", () => {
  it("cuenta los años cumplidos", () => {
    expect(calcularEdad("2000-05-10", HOY)).toBe(26); // birthday today
    expect(calcularEdad("2000-05-11", HOY)).toBe(25); // birthday tomorrow
    expect(calcularEdad("2000-05-09", HOY)).toBe(26); // birthday was yesterday
  });

  it("maneja a quien nació un 29 de febrero", () => {
    expect(calcularEdad("2008-02-29", new Date(2026, 1, 28))).toBe(17);
    expect(calcularEdad("2008-02-29", new Date(2026, 2, 1))).toBe(18);
  });

  it("rechaza fechas inválidas, inexistentes o futuras", () => {
    expect(calcularEdad("", HOY)).toBeNull();
    expect(calcularEdad("10/05/2000", HOY)).toBeNull(); // wrong format
    expect(calcularEdad("2026-02-31", HOY)).toBeNull(); // 31 February does not exist
    expect(calcularEdad("2030-01-01", HOY)).toBeNull(); // future
  });
});

describe("esMayorDeEdad", () => {
  it("el día que cumple 18 ya es mayor; el día antes, no", () => {
    expect(esMayorDeEdad("2008-05-10", HOY)).toBe(true);
    expect(esMayorDeEdad("2008-05-11", HOY)).toBe(false);
  });

  it("una fecha inválida nunca cuenta como mayor de edad", () => {
    expect(esMayorDeEdad("no-es-fecha", HOY)).toBe(false);
  });
});

describe("hoyIso", () => {
  it("da la fecha en formato AAAA-MM-DD", () => {
    expect(hoyIso(HOY)).toBe("2026-05-10");
  });
});

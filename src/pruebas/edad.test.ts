// Pruebas del cálculo de edad: es una regla legal (mayores de 18), así que se prueban los límites.
import { describe, expect, it } from "vitest";
import { calcularEdad, esMayorDeEdad, hoyIso } from "@/lib/edad";

// Fecha «de hoy» fija para que las pruebas den siempre el mismo resultado (10 de mayo de 2026).
const HOY = new Date(2026, 4, 10);

describe("calcularEdad", () => {
  it("cuenta los años cumplidos", () => {
    expect(calcularEdad("2000-05-10", HOY)).toBe(26); // cumple años hoy
    expect(calcularEdad("2000-05-11", HOY)).toBe(25); // cumple mañana
    expect(calcularEdad("2000-05-09", HOY)).toBe(26); // cumplió ayer
  });

  it("maneja a quien nació un 29 de febrero", () => {
    expect(calcularEdad("2008-02-29", new Date(2026, 1, 28))).toBe(17);
    expect(calcularEdad("2008-02-29", new Date(2026, 2, 1))).toBe(18);
  });

  it("rechaza fechas inválidas, inexistentes o futuras", () => {
    expect(calcularEdad("", HOY)).toBeNull();
    expect(calcularEdad("10/05/2000", HOY)).toBeNull(); // formato incorrecto
    expect(calcularEdad("2026-02-31", HOY)).toBeNull(); // el 31 de febrero no existe
    expect(calcularEdad("2030-01-01", HOY)).toBeNull(); // futura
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

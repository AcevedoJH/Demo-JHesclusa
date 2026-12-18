import { beforeEach, describe, expect, it } from "vitest";
import {
  formatoCuentaAtras,
  guardarBloqueo,
  leerBloqueo,
  olvidarBloqueo,
  segundosRestantes,
  textoEspera,
} from "@/lib/cuentaAtras";

describe("formatoCuentaAtras", () => {
  it.each([
    [0, "0:00"],
    [7, "0:07"],
    [60, "1:00"],
    [299.2, "5:00"], // rounded up
    [300, "5:00"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3725, "1:02:05"],
    [-5, "0:00"],
  ])("%s s → %s", (s, esperado) => expect(formatoCuentaAtras(s)).toBe(esperado));
});

describe("textoEspera", () => {
  it.each([
    [1, "es", "1 segundo"],
    [40, "es", "40 segundos"],
    [60, "es", "1 minuto"],
    [61, "es", "2 minutos"],
    [300, "es", "5 minutos"],
    [3600, "es", "1 hora"],
    [3601, "es", "2 horas"],
    [90, "en", "2 minutes"],
    [30, "en", "30 seconds"],
  ] as const)("%i s en %s → %s", (s, idioma, esperado) =>
    expect(textoEspera(s, idioma)).toBe(esperado),
  );
});

describe("segundosRestantes", () => {
  it("cuenta hacia arriba y nunca baja de 0", () => {
    expect(segundosRestantes(10_500, 10_000)).toBe(1);
    expect(segundosRestantes(10_000, 10_000)).toBe(0);
    expect(segundosRestantes(5_000, 10_000)).toBe(0);
    expect(segundosRestantes(null, 10_000)).toBe(0);
  });
});

describe("bloqueo guardado en la pestaña", () => {
  beforeEach(() => sessionStorage.clear());

  it("se guarda y se lee mientras sigue vigente", () => {
    guardarBloqueo({ correo: "a@b.com", hasta: 20_000, intentos: 5 });
    expect(leerBloqueo(10_000)).toEqual({ correo: "a@b.com", hasta: 20_000, intentos: 5 });
  });
  it("migra el nombre antiguo (prefijo jh-) al nuevo sin perder la cuenta atrás", () => {
    sessionStorage.setItem(
      "jh-bloqueo-login",
      JSON.stringify({ correo: "a@b.com", hasta: 20_000, intentos: 5 }),
    );
    expect(leerBloqueo(10_000)).toEqual({ correo: "a@b.com", hasta: 20_000, intentos: 5 });
    expect(sessionStorage.getItem("jh-bloqueo-login")).toBeNull();
    expect(sessionStorage.getItem("jah-bloqueo-login")).not.toBeNull();
  });
  it("caducado, manipulado o absurdo → nada (y se borra)", () => {
    guardarBloqueo({ correo: "a@b.com", hasta: 5_000, intentos: null });
    expect(leerBloqueo(10_000)).toBeNull();
    sessionStorage.setItem("jah-bloqueo-login", "{no es json");
    expect(leerBloqueo(10_000)).toBeNull();
    sessionStorage.setItem("jah-bloqueo-login", JSON.stringify({ correo: 3, hasta: 20_000 }));
    expect(leerBloqueo(10_000)).toBeNull();
    guardarBloqueo({ correo: "a@b.com", hasta: 10_000 + 48 * 3600_000, intentos: null });
    expect(leerBloqueo(10_000)).toBeNull(); // more than 24 h: it is not a block of ours
  });
  it("olvidarBloqueo lo quita", () => {
    guardarBloqueo({ correo: "a@b.com", hasta: 20_000, intentos: null });
    olvidarBloqueo();
    expect(leerBloqueo(10_000)).toBeNull();
  });
});

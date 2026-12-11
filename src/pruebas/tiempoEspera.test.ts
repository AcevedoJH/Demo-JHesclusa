import { describe, expect, it } from "vitest";
import { textoEspera } from "@/lib/tiempoEspera";

describe("textoEspera", () => {
  it.each([
    [1, "es", "1 segundo"],
    [40, "es", "40 segundos"],
    [60, "es", "1 minuto"],
    [61, "es", "2 minutos"], // siempre hacia arriba
    [300, "es", "5 minutos"],
    [3599, "es", "1 hora"],
    [3600, "es", "1 hora"],
    [3601, "es", "2 horas"],
    [0, "es", "1 segundo"],
    [90, "en", "2 minutes"],
    [3600, "en", "1 hour"],
    [30, "en", "30 seconds"],
  ] as const)("%i s en %s → %s", (s, idioma, esperado) => {
    expect(textoEspera(s, idioma)).toBe(esperado);
  });
});

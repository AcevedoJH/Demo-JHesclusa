// @vitest-environment node
// Caducidad del token de Instagram: funciones puras (fecha de emisión → días que quedan).
import { describe, expect, it } from "vitest";
import {
  VIDA_TOKEN_DIAS,
  diasRestantesToken,
  fechaEmisionValida,
} from "@/servidor/mcp/tokenExterno";

const AHORA = Date.parse("2026-12-01T12:00:00Z");

describe("fechaEmisionValida", () => {
  it("acepta AAAA-MM-DD que existen y rechaza el resto", () => {
    expect(fechaEmisionValida("2026-12-01")).toBe(true);
    expect(fechaEmisionValida("2024-02-29")).toBe(true);
    for (const mala of ["2026-02-30", "2026-13-01", "01/12/2026", "2026-1-1", "", "ayer"])
      expect(fechaEmisionValida(mala), mala).toBe(false);
  });
});

describe("diasRestantesToken", () => {
  it("el token dura 60 días desde la emisión", () => {
    expect(VIDA_TOKEN_DIAS).toBe(60);
    expect(diasRestantesToken("2026-12-01", AHORA)).toBe(60);
    expect(diasRestantesToken("2026-11-21", AHORA)).toBe(50);
    expect(diasRestantesToken("2026-10-16", AHORA)).toBe(14);
  });
  it("0 cuando caduca hoy o ya caducó (nunca negativo)", () => {
    expect(diasRestantesToken("2026-10-02", AHORA)).toBe(0);
    expect(diasRestantesToken("2026-01-01", AHORA)).toBe(0);
  });
  it("null si no hay fecha o no es válida", () => {
    expect(diasRestantesToken(null, AHORA)).toBeNull();
    expect(diasRestantesToken(undefined, AHORA)).toBeNull();
    expect(diasRestantesToken("2026-02-30", AHORA)).toBeNull();
  });
});

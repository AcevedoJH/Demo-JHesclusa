// @vitest-environment node
// BE-12 · a1: token y código de una invitación (funciones puras).
import { describe, expect, it } from "vitest";
import {
  generarCodigo,
  generarToken,
  hashToken,
  hmacCodigo,
  huellasIguales,
  normalizarCodigo,
} from "@/servidor/invitaciones/credenciales";

const CLAVE = Buffer.alloc(32, 9);

describe("token del enlace", () => {
  it("es largo, apto para URL y distinto cada vez; solo se guarda su hash", () => {
    const a = generarToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/); // 256 bits en base64url
    expect(generarToken()).not.toBe(a);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(hashToken(generarToken()));
    expect(hashToken(a)).not.toContain(a);
  });
});

describe("código de invitación", () => {
  it("tiene el formato JAH-XXXX-XXXX sin caracteres confusos y no se repite", () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const c = generarCodigo();
      expect(c).toMatch(/^JAH-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
      vistos.add(c);
    }
    expect(vistos.size).toBe(500);
  });

  it("se normaliza: mayúsculas, sin espacios ni guiones, con o sin el prefijo", () => {
    expect(normalizarCodigo("jah-abcd-efgh")).toBe("ABCDEFGH");
    expect(normalizarCodigo(" JAH ABCD EFGH ")).toBe("ABCDEFGH");
    expect(normalizarCodigo("abcdefgh")).toBe("ABCDEFGH");
  });

  it("el HMAC es el mismo para las formas equivalentes y distinto por invitación, clave o código", () => {
    const base = hmacCodigo(CLAVE, "inv-1", "JAH-ABCD-EFGH");
    expect(hmacCodigo(CLAVE, "inv-1", "jah abcd efgh")).toBe(base);
    expect(hmacCodigo(CLAVE, "inv-2", "JAH-ABCD-EFGH")).not.toBe(base);
    expect(hmacCodigo(Buffer.alloc(32, 1), "inv-1", "JAH-ABCD-EFGH")).not.toBe(base);
    expect(hmacCodigo(CLAVE, "inv-1", "JAH-ABCD-EFGJ")).not.toBe(base);
    expect(base).not.toContain("ABCDEFGH");
  });

  it("la comparación en tiempo constante acepta iguales y rechaza distintos o vacíos", () => {
    const h = hmacCodigo(CLAVE, "inv-1", "JAH-ABCD-EFGH");
    expect(huellasIguales(h, h)).toBe(true);
    expect(huellasIguales(h, hmacCodigo(CLAVE, "inv-1", "JAH-ABCD-EFGJ"))).toBe(false);
    expect(huellasIguales(h, "")).toBe(false);
    expect(huellasIguales("", "")).toBe(false);
    expect(huellasIguales(h, h.slice(0, 10))).toBe(false);
  });
});

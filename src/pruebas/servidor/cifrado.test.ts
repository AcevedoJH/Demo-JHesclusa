// @vitest-environment node
// AES-256-GCM encryption: round trip, and that any tampering is detected.
import { describe, expect, it } from "vitest";
import { claveDesdeBase64, cifrar, descifrar, generarClave } from "@/servidor/secretos/cifrado";

describe("cifrado AES-256-GCM", () => {
  it("descifrar devuelve lo cifrado (también con acentos y símbolos)", () => {
    const clave = generarClave();
    for (const texto of ["", "token-123", "Ñandú ✓ — 日本語", "x".repeat(10_000)]) {
      expect(descifrar(clave, cifrar(clave, texto, "ctx"), "ctx")).toBe(texto);
    }
  });

  it("el mismo texto cifrado dos veces da resultados distintos (IV aleatorio) y no contiene el original", () => {
    const clave = generarClave();
    const a = cifrar(clave, "secreto", "ctx");
    const b = cifrar(clave, "secreto", "ctx");
    expect(a).not.toBe(b);
    expect(a).not.toContain("secreto");
    expect(a.startsWith("v1.")).toBe(true);
  });

  it("falla con otra clave, otro contexto o un texto modificado", () => {
    const clave = generarClave();
    const cifrado = cifrar(clave, "secreto", "servidor:1");
    expect(() => descifrar(generarClave(), cifrado, "servidor:1")).toThrow(/No se pudo descifrar/);
    // Binding to the context: a row's encrypted value is of no use in another.
    expect(() => descifrar(clave, cifrado, "servidor:2")).toThrow(/No se pudo descifrar/);
    const partes = cifrado.split(".");
    partes[2] = Buffer.from("manipulado").toString("base64url");
    expect(() => descifrar(clave, partes.join("."), "servidor:1")).toThrow(/No se pudo descifrar/);
  });

  it("rechaza formatos no válidos y claves de longitud incorrecta", () => {
    const clave = generarClave();
    expect(() => descifrar(clave, "no-es-un-cifrado")).toThrow(/formato/);
    expect(() => descifrar(clave, "v2.a.b.c")).toThrow(/formato/);
    expect(() => cifrar(Buffer.alloc(16), "x")).toThrow(/longitud/);
    expect(() => claveDesdeBase64("corta")).toThrow(/32 bytes/);
    expect(claveDesdeBase64(generarClave().toString("base64"))).toHaveLength(32);
  });
});

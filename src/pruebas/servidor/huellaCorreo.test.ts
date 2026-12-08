// @vitest-environment node
// Email fingerprint: keyed, stable and different for different emails.
import { describe, expect, it } from "vitest";
import { huellaCorreo, normalizarCorreo } from "@/servidor/moderacion/huellaCorreo";

const CLAVE = Buffer.alloc(32, 7);
const h = (c: string) => huellaCorreo(CLAVE, c);

describe("huella del correo", () => {
  it("mayúsculas y espacios no cambian la huella", () => {
    expect(h("  Ana@Ejemplo.com ")).toBe(h("ana@ejemplo.com"));
    expect(normalizarCorreo("  Ana@Ejemplo.com ")).toBe("ana@ejemplo.com");
  });
  it("correos distintos o de otro dominio dan huellas distintas", () => {
    expect(h("ana@ejemplo.com")).not.toBe(h("anb@ejemplo.com"));
    expect(h("ana@ejemplo.com")).not.toBe(h("ana@ejemplo.org"));
  });
  it("no es un SHA-256 simple y depende de la clave", () => {
    expect(huellaCorreo(Buffer.alloc(32, 8), "ana@x.com")).not.toBe(h("ana@x.com"));
  });
});

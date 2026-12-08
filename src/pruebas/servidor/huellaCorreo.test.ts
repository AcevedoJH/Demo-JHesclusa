// @vitest-environment node
// Huella del correo (doc 11 §7 y §12.4): los alias de una misma bandeja dan la MISMA huella; correos distintos, no.
import { describe, expect, it } from "vitest";
import {
  canonicoParaHuella,
  huellaCorreo,
  normalizarCorreo,
} from "@/servidor/moderacion/huellaCorreo";

const CLAVE = Buffer.alloc(32, 7);
const h = (c: string) => huellaCorreo(CLAVE, c);

describe("alias del mismo buzón", () => {
  it("mayúsculas y espacios no cambian la huella", () => {
    expect(h("  Ana@Ejemplo.com ")).toBe(h("ana@ejemplo.com"));
  });
  it("+etiqueta se ignora en cualquier dominio", () => {
    expect(h("ana+otra@ejemplo.com")).toBe(h("ana@ejemplo.com"));
    expect(h("ana+a+b@gmail.com")).toBe(h("ana@gmail.com"));
  });
  it("los puntos se ignoran SOLO en Gmail (y googlemail es gmail)", () => {
    expect(h("a.n.a@gmail.com")).toBe(h("ana@gmail.com"));
    expect(h("a.na+x@googlemail.com")).toBe(h("ana@gmail.com"));
    expect(h("a.na@ejemplo.com")).not.toBe(h("ana@ejemplo.com"));
  });
  it("correos distintos o de otro dominio dan huellas distintas", () => {
    expect(h("ana@gmail.com")).not.toBe(h("anb@gmail.com"));
    expect(h("ana@gmail.com")).not.toBe(h("ana@outlook.com"));
    expect(h("ana@ejemplo.com")).not.toBe(h("ana@ejemplo.org"));
  });
  it("no es un SHA-256 simple y depende de la clave", () => {
    expect(huellaCorreo(Buffer.alloc(32, 8), "ana@x.com")).not.toBe(h("ana@x.com"));
  });
  it("entradas raras no rompen nada", () => {
    expect(canonicoParaHuella("sin-arroba")).toBe("sin-arroba");
    expect(canonicoParaHuella("+@x.com")).toBe("+@x.com");
  });
  it("la confirmación al bloquear sigue comparando el correo exacto (sin colapsar alias)", () => {
    expect(normalizarCorreo("Ana+x@Gmail.com")).not.toBe(normalizarCorreo("ana@gmail.com"));
  });
});

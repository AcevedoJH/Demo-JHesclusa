// Pruebas del sistema de idiomas: que ES y EN estén completos y que traducir funcione.
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { en } from "@/i18n/en";
import { traducir } from "@/i18n/proveedor";

describe("diccionarios", () => {
  it("español e inglés tienen exactamente las mismas claves", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });

  it("ningún texto está vacío", () => {
    for (const [clave, texto] of [...Object.entries(es), ...Object.entries(en)]) {
      expect(texto.trim(), `la clave ${clave} está vacía`).not.toBe("");
    }
  });

  it("los huecos {x} son los mismos en ambos idiomas", () => {
    const huecos = (texto: string) => (texto.match(/\{\w+\}/g) ?? []).sort();
    for (const clave of Object.keys(es) as (keyof typeof es)[]) {
      expect(huecos(en[clave]), `huecos distintos en ${clave}`).toEqual(huecos(es[clave]));
    }
  });
});

describe("traducir()", () => {
  it("devuelve el texto del idioma pedido", () => {
    expect(traducir("es", "loginTitle")).toBe(es.loginTitle);
    expect(traducir("en", "loginTitle")).toBe(en.loginTitle);
  });

  it("rellena los huecos con las variables", () => {
    expect(traducir("es", "agoS", { n: 12 })).toContain("12");
    expect(traducir("en", "agoS", { n: 12 })).not.toContain("{n}");
  });
});

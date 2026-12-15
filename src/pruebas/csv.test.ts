import { describe, expect, it } from "vitest";
import { aCsv } from "@/lib/csv";
import { diasHasta } from "@/lib/fechas";

describe("CSV de «mis datos»", () => {
  it("aplana objetos y listas en filas campo,valor", () => {
    const csv = aCsv({
      cuenta: { correo: "a@b.es", dosFactores: false },
      tokens: [{ nombre: "x" }],
      vacia: [],
    });
    expect(csv).toBe(
      "campo,valor\r\ncuenta.correo,a@b.es\r\ncuenta.dosFactores,false\r\ntokens[0].nombre,x\r\nvacia,[]\r\n",
    );
  });
  it("entrecomilla comas, comillas y saltos de línea, y desactiva fórmulas", () => {
    const csv = aCsv({
      a: 'di "hola", ya',
      b: "=SUMA(1;2)",
      c: "-5",
      d: "línea\nsegunda",
      n: null,
    });
    expect(csv).toContain('a,"di ""hola"", ya"');
    expect(csv).toContain("b,'=SUMA(1;2)");
    expect(csv).toContain("c,'-5");
    expect(csv).toContain('d,"línea\nsegunda"');
    expect(csv).toContain("n,\r\n");
  });
});

describe("días que faltan", () => {
  it("cuenta días de calendario y nunca baja de 0", () => {
    const ahora = new Date("2026-12-16T12:00:00Z");
    expect(diasHasta("2026-12-30", ahora)).toBe(14);
    expect(diasHasta("2026-12-16", ahora)).toBe(0);
    expect(diasHasta("2026-12-01", ahora)).toBe(0);
  });
});

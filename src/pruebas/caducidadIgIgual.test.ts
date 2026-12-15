import { describe, expect, it } from "vitest";
import { caducidadIgIgual, estadoInicialIg } from "@/componentes/servidores/CaducidadToken";

// «Guardar» del token de Instagram se apaga mientras no haya nada distinto de lo guardado.
describe("caducidadIgIgual", () => {
  const guardado = { tokenEmitidoEn: "2026-12-01", tokenValidoDias: 60, tokenAvisoDias: 7 };

  it("dos estados con los mismos valores son iguales (Guardar apagado)", () => {
    expect(caducidadIgIgual(estadoInicialIg(guardado), estadoInicialIg(guardado))).toBe(true);
  });

  it("cambiar el aviso, la fecha o la vigencia los hace distintos (Guardar encendido)", () => {
    const base = estadoInicialIg(guardado);
    expect(caducidadIgIgual({ ...base, aviso: 14 }, estadoInicialIg(guardado))).toBe(false);
    expect(caducidadIgIgual({ ...base, emitido: "2026-12-02" }, estadoInicialIg(guardado))).toBe(
      false,
    );
    expect(caducidadIgIgual(estadoInicialIg({ ...guardado, tokenValidoDias: 30 }), base)).toBe(
      false,
    );
  });
});

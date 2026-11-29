// Ajustes de la persona de ejemplo: plazo de la papelera (aprobado 2026-11-29).
import { describe, expect, it } from "vitest";
import { crearFuenteAjustesMock } from "@/datos/mock/ajustes";
import { DIAS_PAPELERA, DIAS_PAPELERA_DEFECTO, type DiasPapelera } from "@/datos/tipos";

describe("ajustes de ejemplo", () => {
  it("por defecto, 30 días", async () => {
    expect(DIAS_PAPELERA_DEFECTO).toBe(30);
    expect((await crearFuenteAjustesMock({ latenciaMs: 0 }).obtener()).diasPapelera).toBe(30);
  });

  it("admite solo los plazos aprobados y los recuerda", async () => {
    const f = crearFuenteAjustesMock({ latenciaMs: 0 });
    for (const dias of DIAS_PAPELERA) {
      expect((await f.guardar({ diasPapelera: dias })).diasPapelera).toBe(dias);
    }
    expect((await f.obtener()).diasPapelera).toBe(90);
  });

  it("rechaza un plazo no permitido, también «nunca» o más de 90 días", async () => {
    const f = crearFuenteAjustesMock({ latenciaMs: 0 });
    for (const malo of [0, 1, 45, 365, -1]) {
      await expect(f.guardar({ diasPapelera: malo as DiasPapelera })).rejects.toMatchObject({
        codigo: "validacion",
      });
    }
    expect((await f.obtener()).diasPapelera).toBe(30);
  });
});

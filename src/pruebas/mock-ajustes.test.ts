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

describe("confirmaciones de ejemplo", () => {
  it("por defecto todas piden confirmación; se pueden desactivar una a una y volver a activar", async () => {
    const f = crearFuenteAjustesMock({ latenciaMs: 0 });
    expect((await f.obtener()).confirmaciones).toEqual({
      revocarToken: true,
      revocarInvitacion: true,
      enviarAPapelera: true,
      desconectarServidor: true,
    });
    const tras = await f.guardar({ confirmaciones: { revocarToken: false } });
    expect(tras.confirmaciones).toEqual({
      revocarToken: false,
      revocarInvitacion: true,
      enviarAPapelera: true,
      desconectarServidor: true,
    });
    expect(
      (await f.guardar({ confirmaciones: { revocarToken: true } })).confirmaciones.revocarToken,
    ).toBe(true);
  });

  it("rechaza una clave que no existe (p. ej. una acción irreversible no se puede desactivar)", async () => {
    const f = crearFuenteAjustesMock({ latenciaMs: 0 });
    await expect(
      f.guardar({ confirmaciones: { eliminarParaSiempre: false } as never }),
    ).rejects.toMatchObject({ codigo: "validacion" });
  });
});

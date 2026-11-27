// Pruebas de la cola de moderación de ejemplo y de las reglas del doc 11 §5.4 y §6.
import { describe, expect, it } from "vitest";
import { crearFuenteModeracionMock } from "@/datos/mock/moderacion";

const AHORA = new Date("2026-11-27T10:00:00.000Z");
const nueva = () => crearFuenteModeracionMock({ latenciaMs: 0, ahora: () => AHORA });

describe("moderación de ejemplo", () => {
  it("lista casos con plazos distintos: crítico 24 h, el resto 3 días hábiles", async () => {
    const casos = await nueva().listar();
    expect(casos.map((c) => c.id)).toEqual(["c-1", "c-2", "c-3"]);
    const critico = casos.find((c) => c.severidad === "critical")!;
    expect(Date.parse(critico.vence) - AHORA.getTime()).toBe(24 * 3_600_000);
    expect(casos.every((c) => c.estado !== "done")).toBe(true);
  });

  it("falso positivo: reactiva sin aviso (los avisos no cambian) y el caso queda resuelto", async () => {
    const f = nueva();
    const r = await f.resolver("c-1", "reactivate_clear", "Era un ejemplo de formación");
    expect(r).toMatchObject({ estado: "done", decision: "reactivate_clear", avisos: 0 });
    expect((await f.listar()).find((c) => c.id === "c-1")?.estado).toBe("done");
  });

  it("reactivar con aviso suma uno (1.º y 2.º aviso)", async () => {
    const f = nueva();
    expect((await f.resolver("c-1", "reactivate_warn", "Incumplimiento real")).avisos).toBe(1);
    expect((await f.resolver("c-2", "reactivate_warn", "Incumplimiento real")).avisos).toBe(2);
  });

  it("al TERCER aviso no se puede reactivar con aviso: hay que bloquear (o dar por falso positivo)", async () => {
    const f = nueva();
    await expect(f.resolver("c-3", "reactivate_warn", "Otra vez")).rejects.toMatchObject({
      codigo: "validacion",
    });
    expect((await f.listar()).find((c) => c.id === "c-3")?.estado).toBe("open");
    expect(
      await f.resolver("c-3", "block", "Tercera infracción tras revisión humana"),
    ).toMatchObject({ estado: "done", decision: "block" });
  });

  it("bloquear está siempre permitido, también con 0 avisos (infracción crítica)", async () => {
    const r = await nueva().resolver("c-2", "block", "Phishing evidente");
    expect(r).toMatchObject({ estado: "done", decision: "block" });
  });

  it("la motivación es obligatoria y como máximo de 500 caracteres", async () => {
    const f = nueva();
    for (const motivo of ["", "   ", "x".repeat(501)]) {
      await expect(f.resolver("c-1", "block", motivo), motivo.slice(0, 5)).rejects.toMatchObject({
        codigo: "validacion",
      });
    }
    expect((await f.listar()).find((c) => c.id === "c-1")?.estado).toBe("open");
    await expect(f.resolver("c-1", "block", "x".repeat(500))).resolves.toMatchObject({
      estado: "done",
    });
  });

  it("un caso resuelto no se resuelve otra vez y uno inexistente da error", async () => {
    const f = nueva();
    await f.resolver("c-1", "reactivate_clear", "ok");
    await expect(f.resolver("c-1", "block", "ok")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.resolver("no-existe", "block", "ok")).rejects.toMatchObject({
      codigo: "no_existe",
    });
  });
});

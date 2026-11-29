// @vitest-environment node
// Argumentos de los scripts de administración.
import { describe, expect, it } from "vitest";
import { exigir, leerArgumentos, texto } from "@/servidor/cli/argumentos";

describe("leerArgumentos", () => {
  it("separa el comando de las opciones, con «--opcion valor» o «--opcion=valor»", () => {
    const a = leerArgumentos([
      "titular",
      "--correo",
      "a@b.es",
      "--nombre=Javier Acevedo",
      "--sin-comprobar",
    ]);
    expect(a.comando).toBe("titular");
    expect(a.opciones).toEqual({
      correo: "a@b.es",
      nombre: "Javier Acevedo",
      "sin-comprobar": true,
    });
  });

  it("sin comando devuelve undefined; un argumento suelto es un error", () => {
    expect(leerArgumentos([]).comando).toBeUndefined();
    expect(leerArgumentos(["--ayuda"]).comando).toBeUndefined();
    expect(() => leerArgumentos(["titular", "suelto"])).toThrow(/inesperado/);
  });

  it("exigir dice qué opción falta; un interruptor no cuenta como valor", () => {
    const a = leerArgumentos(["servidor", "--slug", "instagram", "--sin-comprobar"]);
    expect(exigir(a, "slug")).toBe("instagram");
    expect(() => exigir(a, "nombre")).toThrow("--nombre");
    expect(texto(a, "sin-comprobar")).toBeUndefined();
  });
});

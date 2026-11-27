// Pruebas del contacto con soporte de ejemplo.
import { describe, expect, it } from "vitest";
import { crearFuenteContactoMock, MAX_MENSAJES_SEGUIDOS } from "@/datos/mock/contacto";
import type { SolicitudContacto } from "@/datos/tipos";

const nueva = () =>
  crearFuenteContactoMock({ latenciaMs: 0, ahora: () => new Date("2026-11-27T10:00:00.000Z") });
const base: SolicitudContacto = {
  tipo: "doubt",
  asunto: "Una duda",
  mensaje: "¿Cómo conecto Claude Code?",
  correo: "yo@ejemplo.com",
  web: "",
};

describe("contacto con soporte de ejemplo", () => {
  it("devuelve un acuse con referencia SOP-… y fecha", async () => {
    const a = await nueva().enviar(base);
    expect(a.referencia).toMatch(/^SOP-[A-HJ-NP-Z2-9]{6}$/);
    expect(a.recibidoEn).toBe("2026-11-27T10:00:00.000Z");
  });

  it("exige asunto, mensaje y un correo válido (hace falta para responder); acota los tamaños", async () => {
    const f = nueva();
    for (const cambio of [
      { asunto: " " },
      { mensaje: "" },
      { correo: "" },
      { correo: "no-es-correo" },
      { asunto: "x".repeat(121) },
      { mensaje: "x".repeat(2001) },
    ]) {
      await expect(
        f.enviar({ ...base, ...cambio }),
        JSON.stringify(cambio).slice(0, 30),
      ).rejects.toMatchObject({ codigo: "validacion" });
    }
  });

  it("anti-spam: límite de envíos seguidos y campo trampa", async () => {
    const f = nueva();
    const robot = await f.enviar({ ...base, web: "http://spam.example" });
    expect(robot.referencia).toMatch(/^SOP-/);
    expect(f.recibidos()).toEqual([]);
    for (let n = 1; n < MAX_MENSAJES_SEGUIDOS; n++) await f.enviar(base);
    await expect(f.enviar(base)).rejects.toMatchObject({ codigo: "limite" });
  });
});

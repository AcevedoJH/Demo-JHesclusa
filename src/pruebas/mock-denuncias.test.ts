// Pruebas del canal de denuncias de ejemplo y de sus reglas (doc 11 §8, DSA art. 16).
import { describe, expect, it } from "vitest";
import { crearFuenteDenunciasMock, MAX_DENUNCIAS_SEGUIDAS } from "@/datos/mock/denuncias";
import type { SolicitudDenuncia } from "@/datos/tipos";

const AHORA = new Date("2026-11-27T10:00:00.000Z");
const nueva = () => crearFuenteDenunciasMock({ latenciaMs: 0, ahora: () => AHORA });

const base: SolicitudDenuncia = {
  contenido: "Una publicación con datos personales de un tercero",
  ubicacion: "https://jahesclusa.acevedojavier.dev/ejemplo/123",
  motivo: "Publica el DNI de una persona sin su consentimiento",
  nombre: "Ana Pérez",
  correo: "ana@ejemplo.com",
  buenaFe: true,
  abusoInfantil: false,
  web: "",
};

describe("denuncias de ejemplo", () => {
  it("devuelve un acuse con referencia y fecha", async () => {
    const acuse = await nueva().enviar(base);
    expect(acuse.referencia).toMatch(/^DEN-[A-HJ-NP-Z2-9]{6}$/);
    expect(acuse.recibidaEn).toBe(AHORA.toISOString());
  });

  it("dos denuncias tienen referencias distintas", async () => {
    const f = nueva();
    expect((await f.enviar(base)).referencia).not.toBe((await f.enviar(base)).referencia);
  });

  it("exige qué contenido es, dónde está, por qué es ilícito y la declaración de buena fe", async () => {
    const f = nueva();
    for (const cambio of [
      { contenido: "  " },
      { ubicacion: "" },
      { motivo: " " },
      { buenaFe: false },
    ]) {
      await expect(f.enviar({ ...base, ...cambio }), JSON.stringify(cambio)).rejects.toMatchObject({
        codigo: "validacion",
      });
    }
  });

  it("nombre y correo son obligatorios (DSA art. 16.2.c) salvo en abuso sexual infantil", async () => {
    const f = nueva();
    for (const cambio of [{ nombre: " " }, { correo: "" }]) {
      await expect(f.enviar({ ...base, ...cambio }), JSON.stringify(cambio)).rejects.toMatchObject({
        codigo: "validacion",
      });
    }
    // Con la excepción de abuso sexual infantil se puede avisar sin identificarse.
    await expect(
      f.enviar({ ...base, nombre: "", correo: "", abusoInfantil: true }),
    ).resolves.toBeDefined();
  });

  it("el correo debe ser válido; los textos tienen un máximo", async () => {
    const f = nueva();
    await expect(f.enviar({ ...base, correo: "no-es-correo" })).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(f.enviar({ ...base, correo: "yo@ejemplo.com" })).resolves.toBeDefined();
    await expect(f.enviar({ ...base, motivo: "x".repeat(2001) })).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(f.enviar({ ...base, ubicacion: "x".repeat(501) })).rejects.toMatchObject({
      codigo: "validacion",
    });
  });

  it("anti-spam: pasado el máximo de envíos seguidos, pide esperar", async () => {
    const f = nueva();
    for (let n = 0; n < MAX_DENUNCIAS_SEGUIDAS; n++) await f.enviar(base);
    await expect(f.enviar(base)).rejects.toMatchObject({ codigo: "limite" });
  });

  it("anti-spam: un robot (campo trampa lleno) recibe un acuse normal pero su denuncia se descarta", async () => {
    const f = nueva();
    const robot = await f.enviar({ ...base, web: "http://spam.example" });
    expect(robot.referencia).toMatch(/^DEN-/);
    expect(f.recibidas()).toEqual([]);
    const persona = await f.enviar(base);
    expect(f.recibidas()).toEqual([persona.referencia]);
  });
});

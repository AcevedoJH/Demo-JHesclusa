// @vitest-environment node
// Texto versionado de la declaración de confianza (BE-6, 6.3).
import { describe, expect, it } from "vitest";
import {
  VERSION_ACTUAL_DECLARACION,
  VERSIONES_DECLARACION,
  textoCanonico,
  textoDeclaracion,
} from "@/contenido/declaracionConfianza";
import { huellaTextoNavegador } from "@/contenido/declaracionConfianza";
import { comprobarDeclaracion, huellaTexto, huellasPublicadas } from "@/servidor/confianza/texto";

/**
 * HUELLAS CONGELADAS de las versiones ya publicadas. Si esta prueba falla es porque se EDITÓ un texto
 * publicado: no se edita, se AÑADE una versión nueva en `declaracionConfianza.ts` (y aquí su fila).
 */
const CONGELADAS: Record<string, { es: string; en: string }> = {
  "2026-12-02.1": {
    es: "487ee9739b2ec1d652ab2578589ea5ee23ffbe013ee114e9cee3f64f5f15e0c6",
    en: "bdb6b9611c9d14dc0063b0cf708569501eb6d63eac87f685f829886c75df3ab0",
  },
  // Corrige el nombre de la marca (JHesclusa); la versión anterior queda congelada, sin editar.
  "2026-12-04.1": {
    es: "842bee44a8565ee913d952d07efdc94e0915a6bb032f64bad7b2e27a0cde7fc5",
    en: "0ca5909891bc0486cba770a2cc3ca50ed03b699cdd632784b5caf4c24390d226",
  },
  // Texto al día con las páginas legales: no es encargado, podemos bloquearlo, qué se registra y cuánto se conserva.
  "2026-12-04.2": {
    es: "daab532631843f82d45e16941eeb6bc27f2a5a7dd889b3c601f3a3b017564105",
    en: "e6996fae62dbd35205255520842f106de10410bd84b102618bfacaee46fa9fac",
  },
};

describe("texto de la declaración", () => {
  it("cada versión publicada conserva su huella (solo se añade, nunca se edita)", () => {
    for (const v of VERSIONES_DECLARACION) {
      expect({ es: huellaTexto("es", v.version), en: huellaTexto("en", v.version) }).toEqual(
        CONGELADAS[v.version],
      );
    }
    expect(Object.keys(CONGELADAS)).toEqual(VERSIONES_DECLARACION.map((v) => v.version));
  });
  it("las versiones son únicas y la vigente es la última", () => {
    const ids = VERSIONES_DECLARACION.map((v) => v.version);
    expect(new Set(ids).size).toBe(ids.length);
    expect(VERSION_ACTUAL_DECLARACION).toBe(ids[ids.length - 1]);
  });
  it("los dos idiomas tienen el mismo número de puntos y huellas distintas", () => {
    for (const v of VERSIONES_DECLARACION) {
      expect(v.es.puntos.length).toBe(v.en.puntos.length);
      expect(huellaTexto("es", v.version)).not.toBe(huellaTexto("en", v.version));
    }
    expect(huellasPublicadas()).toHaveLength(VERSIONES_DECLARACION.length * 2);
  });
  it("la forma canónica lleva la dirección como hueco, no el valor", () => {
    const t = textoDeclaracion("es")!;
    expect(textoCanonico(t)).toContain("{url}");
    expect(textoCanonico(t)).toContain("{host}");
  });
  it("versión o idioma desconocidos no tienen texto ni huella", () => {
    expect(textoDeclaracion("es", "1999")).toBeNull();
    expect(huellaTexto("es", "1999")).toBeNull();
  });
});

describe("comprobarDeclaracion", () => {
  const sha = huellaTexto("es")!;
  it("acepta la versión vigente con su huella exacta", () => {
    const r = comprobarDeclaracion(VERSION_ACTUAL_DECLARACION, "es", sha);
    expect(r).toMatchObject({
      ok: true,
      declaracion: { textoVersion: `${VERSION_ACTUAL_DECLARACION}/es`, textoSha256: sha },
    });
  });
  it("rechaza huella distinta, versión o idioma desconocidos", () => {
    expect(comprobarDeclaracion(VERSION_ACTUAL_DECLARACION, "es", "0".repeat(64))).toEqual({
      ok: false,
      code: "declaration_mismatch",
    });
    expect(comprobarDeclaracion("1999", "es", sha)).toEqual({
      ok: false,
      code: "declaration_unknown",
    });
    expect(comprobarDeclaracion(VERSION_ACTUAL_DECLARACION, "fr", sha)).toEqual({
      ok: false,
      code: "declaration_unknown",
    });
    expect(comprobarDeclaracion(VERSION_ACTUAL_DECLARACION, "en", sha)).toEqual({
      ok: false,
      code: "declaration_mismatch",
    });
  });
});

describe("huella del navegador", () => {
  it("es idéntica a la del servidor (por eso el servidor puede comprobar que se vio el texto exacto)", async () => {
    expect(await huellaTextoNavegador("es")).toBe(huellaTexto("es"));
    expect(await huellaTextoNavegador("en")).toBe(huellaTexto("en"));
  });
});

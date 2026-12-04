// Pruebas de las especificaciones de Instagram aplicadas por JHesclusa (doc 34).
import { describe, expect, it } from "vitest";
import { LIMITES_MEDIO, contarMenciones, validarMedio } from "@/lib/especificacionesInstagram";
import { MAX_MENCIONES, validarCambios } from "@/lib/reglasPublicacion";

const claves = (tipo: string, url: string) => validarMedio({ tipo, url }).map((p) => p.clave);

describe("límites de Instagram (documentación de Meta, doc 34)", () => {
  it("recoge los números oficiales", () => {
    expect(LIMITES_MEDIO.foto.pesoMaxMB).toBe(8);
    expect(LIMITES_MEDIO.foto.aspectoMin).toBe(0.8);
    expect(LIMITES_MEDIO.foto.aspectoMax).toBe(1.91);
    expect(LIMITES_MEDIO.reel.pesoMaxMB).toBe(300);
    expect(LIMITES_MEDIO.reel.duracionMaxS).toBe(900);
    expect(LIMITES_MEDIO.story.duracionMaxS).toBe(60);
    expect(LIMITES_MEDIO.story.pesoMaxVideoMB).toBe(100);
    expect(LIMITES_MEDIO.carrusel.maxElementos).toBe(20);
    expect(LIMITES_MEDIO.cuotaPublicaciones24h).toBe(50);
  });
});

describe("validarMedio: lo que Instagram aceptará", () => {
  it("acepta una foto JPEG, un Reel MP4/MOV y una Story de imagen o de vídeo con dirección directa", () => {
    expect(claves("IMAGE", "https://recuperafit.es/instagram/a.jpg")).toEqual([]);
    expect(claves("IMAGE", "https://cdn.ejemplo.com/media/A.JPEG")).toEqual([]);
    expect(claves("REELS", "https://cdn.ejemplo.com/v/clip.mp4")).toEqual([]);
    expect(claves("REELS", "https://cdn.ejemplo.com/v/clip.mov")).toEqual([]);
    expect(claves("STORIES", "https://cdn.ejemplo.com/s/1.jpg")).toEqual([]);
    expect(claves("STORIES", "https://cdn.ejemplo.com/s/1.mp4")).toEqual([]);
  });

  it("exige HTTPS", () => {
    expect(claves("IMAGE", "http://cdn.ejemplo.com/a.jpg")).toContain("mediaErrHttps");
  });

  it("rechaza usuario y contraseña en la dirección", () => {
    expect(claves("IMAGE", "https://u:p@cdn.ejemplo.com/a.jpg")).toContain("mediaErrCreds");
  });

  it("solo admite caracteres ASCII (sin tildes, ñ ni espacios)", () => {
    expect(claves("IMAGE", "https://cdn.ejemplo.com/año.jpg")).toContain("mediaErrAscii");
    expect(claves("IMAGE", "https://cdn.ejemplo.com/mi foto.jpg")).toContain("mediaErrAscii");
    expect(claves("IMAGE", "https://cdn.ejemplo.com/mi%20foto.jpg")).not.toContain("mediaErrAscii");
  });

  it("rechaza localhost, direcciones IP y nombres internos", () => {
    for (const u of [
      "https://localhost/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://192.168.1.5/a.jpg",
      "https://[::1]/a.jpg",
      "https://servidor/a.jpg",
      "https://nas.local/a.jpg",
      "https://app.internal/a.jpg",
    ])
      expect(claves("IMAGE", u), u).toContain("mediaErrPublic");
  });

  it("rechaza puertos distintos del 443", () => {
    expect(claves("IMAGE", "https://cdn.ejemplo.com:8443/a.jpg")).toContain("mediaErrPort");
    expect(claves("IMAGE", "https://cdn.ejemplo.com:443/a.jpg")).not.toContain("mediaErrPort");
  });

  it("rechaza los enlaces de «compartir» (devuelven una página, no el archivo)", () => {
    for (const u of [
      "https://drive.google.com/file/d/abc/view.jpg",
      "https://www.dropbox.com/s/abc/a.jpg",
      "https://1drv.ms/i/s!abc.jpg",
      "https://we.tl/t-abc.jpg",
    ])
      expect(claves("IMAGE", u), u).toContain("mediaErrShare");
  });

  it("la extensión debe corresponder al tipo: fotos JPEG (no PNG/WebP/HEIC), vídeos MP4/MOV", () => {
    for (const ext of ["png", "webp", "heic", "gif"])
      expect(claves("IMAGE", `https://cdn.ejemplo.com/a.${ext}`), ext).toContain(
        "mediaErrExtImage",
      );
    expect(claves("IMAGE", "https://cdn.ejemplo.com/a")).toContain("mediaErrExtImage");
    expect(claves("IMAGE", "https://cdn.ejemplo.com/a.mp4")).toContain("mediaErrExtImage");
    expect(claves("REELS", "https://cdn.ejemplo.com/a.jpg")).toContain("mediaErrExtVideo");
    expect(claves("REELS", "https://cdn.ejemplo.com/a.avi")).toContain("mediaErrExtVideo");
    expect(claves("STORIES", "https://cdn.ejemplo.com/a.png")).toContain("mediaErrExtStory");
  });

  it("no admite otros tipos (el vídeo de feed y los demás) ni direcciones que no son URL", () => {
    expect(claves("VIDEO", "https://cdn.ejemplo.com/a.mp4")).toContain("mediaErrType");
    expect(claves("IMAGE", "esto no es una url")).toContain("mediaErrUrl");
  });

  it("junta todos los problemas a la vez", () => {
    const todos = claves("IMAGE", "http://localhost:3000/a.png");
    expect(todos).toEqual(
      expect.arrayContaining([
        "mediaErrHttps",
        "mediaErrPublic",
        "mediaErrPort",
        "mediaErrExtImage",
      ]),
    );
  });
});

describe("menciones (@): máximo 20", () => {
  it("las cuenta sin confundirlas con correos", () => {
    expect(contarMenciones("hola @ana y @luis_2, escribe a yo@correo.com")).toBe(2);
    expect(contarMenciones("sin menciones #hashtag")).toBe(0);
  });

  it("validarCambios rechaza más de 20 y admite 20", () => {
    const con = (n: number) => Array.from({ length: n }, (_, i) => `@u${i}`).join(" ");
    expect(validarCambios("IMAGE", { texto: con(MAX_MENCIONES) })).toEqual([]);
    const problemas = validarCambios("IMAGE", { texto: con(MAX_MENCIONES + 1) });
    expect(problemas.map((p) => p.campo)).toEqual(["texto"]);
    expect(problemas[0]?.mensaje).toMatch(/menciones/);
  });
});

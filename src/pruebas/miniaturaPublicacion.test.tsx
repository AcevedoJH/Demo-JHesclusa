// List thumbnail: photo if it is an image; FIRST FRAME if it is a video (Reel/Story .mp4); gradient if it fails.
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MiniaturaPublicacion } from "@/componentes/panel/MiniaturaPublicacion";
import type { Publicacion } from "@/datos/tipos";

function pub(tipo: "IMAGE" | "REELS" | "STORIES", url: string): Publicacion {
  return { muestraColor: 1, medio: { tipo, url } } as unknown as Publicacion;
}

describe("MiniaturaPublicacion", () => {
  it("un Reel muestra un <video> mudo, sin controles y que solo pide la cabecera", () => {
    const { container } = render(
      <MiniaturaPublicacion
        publicacion={pub("REELS", "https://cdn.ejemplo.com/m/a.mp4?X-Sig=abc")}
      />,
    );
    const v = container.querySelector("video.thumb-img") as HTMLVideoElement;
    expect(v).not.toBeNull();
    expect(v.getAttribute("src")).toBe("https://cdn.ejemplo.com/m/a.mp4?X-Sig=abc#t=0.001");
    expect(v.muted).toBe(true);
    expect(v.getAttribute("preload")).toBe("metadata");
    expect(v.hasAttribute("controls")).toBe(false);
    expect(v.hasAttribute("autoplay")).toBe(false);
    expect(container.querySelector("img")).toBeNull();
  });

  it("una Story .mp4 también; una Story .jpg no es vídeo", () => {
    const a = render(
      <MiniaturaPublicacion publicacion={pub("STORIES", "https://cdn.ejemplo.com/m/s.mov")} />,
    );
    expect(a.container.querySelector("video")).not.toBeNull();
    const b = render(
      <MiniaturaPublicacion publicacion={pub("STORIES", "https://cdn.ejemplo.com/m/s.jpg")} />,
    );
    expect(b.container.querySelector("video")).toBeNull();
  });

  it("si el vídeo no carga, vuelve al degradado; una imagen sigue usando <img>", () => {
    const { container } = render(
      <MiniaturaPublicacion publicacion={pub("REELS", "https://cdn.ejemplo.com/m/a.mp4")} />,
    );
    fireEvent.error(container.querySelector("video") as HTMLVideoElement);
    expect(container.querySelector("video")).toBeNull();
    const img = render(
      <MiniaturaPublicacion publicacion={pub("IMAGE", "https://cdn.ejemplo.com/m/a.jpg")} />,
    );
    expect(img.container.querySelector("img.thumb-img")).not.toBeNull();
  });
});

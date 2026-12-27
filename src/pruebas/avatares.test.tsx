import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Avatar } from "@/componentes/ui/Avatar";
import { AVATARES, IDS_AVATAR, esAvatarValido, svgAvatar, urlAvatar } from "@/lib/avatares";

describe("avatares prediseñados", () => {
  it("hay 16 dibujos en 3 grupos de tono y 17 imágenes de marca (la familia de la mascota), con ids únicos", () => {
    expect(AVATARES).toHaveLength(33);
    expect(new Set(IDS_AVATAR).size).toBe(33);
    expect(AVATARES.filter((a) => a.grupo === "jh").map((a) => a.id)).toEqual(
      Array.from({ length: 17 }, (_, i) => `jh${i + 1}`),
    );
    for (const g of ["calido", "frio", "suave"])
      expect(AVATARES.some((a) => a.grupo === g)).toBe(true);
    for (const a of AVATARES) {
      if (a.grupo === "jh") {
        expect(svgAvatar(a.id)).toBeNull();
        expect(urlAvatar(a.id)).toBe(`/avatares/${a.id}.webp`);
      } else {
        expect(svgAvatar(a.id)).toMatch(/^<svg[\s\S]*<\/svg>$/);
        expect(urlAvatar(a.id)).toBeNull();
      }
    }
  });
  it("un id desconocido o vacío no tiene dibujo ni es válido", () => {
    for (const x of ["zz", "", null, undefined, "<svg>"]) expect(svgAvatar(x as never)).toBeNull();
    expect(esAvatarValido("p01")).toBe(true);
    expect(esAvatarValido("jh2")).toBe(true);
    expect(esAvatarValido("f1")).toBe(false);
    expect(esAvatarValido(3)).toBe(false);
  });
  it("sin avatar (o con uno que ya no existe) se pintan las iniciales", () => {
    const { rerender } = render(<Avatar nombre="Ana López" avatar={null} data-testid="a" />);
    expect(screen.getByTestId("a")).toHaveTextContent("AL");
    rerender(<Avatar nombre="Ana López" avatar="borrado" data-testid="a" />);
    expect(screen.getByTestId("a")).toHaveTextContent("AL");
    rerender(<Avatar nombre="Ana López" avatar="p01" data-testid="a" />);
    expect(screen.getByTestId("a").querySelector("svg")).not.toBeNull();
    rerender(<Avatar nombre="Ana López" avatar="jh1" data-testid="a" />);
    expect(screen.getByTestId("a").querySelector("img")).toHaveAttribute(
      "src",
      "/avatares/jh1.webp",
    );
  });
});

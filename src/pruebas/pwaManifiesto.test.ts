// Level 1 PWA: the manifest is valid for the browser to offer "Install app", its icons really exist in
// `public/` and there is NO service worker (level 2, separate decision).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest, { COLOR_MARCA } from "@/app/manifest";

const PUBLIC = join(process.cwd(), "public");

describe("manifiesto de la app instalable", () => {
  const m = manifest();

  it("tiene lo que exige el navegador para instalar: nombre, arranque, modo app e iconos 192 y 512", () => {
    expect(m.name).toBe("JHesclusa");
    expect(m.short_name).toBe("JHesclusa");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/inbox");
    expect(m.scope).toBe("/");
    expect(m.theme_color).toBe(COLOR_MARCA);
    const tamanos = (m.icons ?? []).map((i) => i.sizes);
    expect(tamanos).toContain("192x192");
    expect(tamanos).toContain("512x512");
  });

  it("incluye un icono «maskable» y otro «any», y todos existen como archivo", () => {
    const iconos = m.icons ?? [];
    expect(iconos.some((i) => i.purpose === "maskable")).toBe(true);
    expect(iconos.some((i) => i.purpose === "any")).toBe(true);
    for (const i of iconos) expect(existsSync(join(PUBLIC, i.src)), i.src).toBe(true);
    expect(existsSync(join(PUBLIC, "icons", "apple-touch-icon.png"))).toBe(true);
  });

  it("sigue sin haber service worker (sería el nivel 2: decisión aparte)", () => {
    const archivos = readdirSync(PUBLIC);
    expect(archivos.filter((a) => /^(sw|service-?worker)/i.test(a))).toEqual([]);
  });
});

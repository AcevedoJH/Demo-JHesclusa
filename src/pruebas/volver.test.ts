import { describe, expect, it } from "vitest";
import { enlaceAlPanel, rutaVolverSegura } from "@/lib/volver";

describe("volver tras entrar", () => {
  it("acepta rutas internas del panel", () => {
    expect(rutaVolverSegura("/settings/tokens")).toBe("/settings/tokens");
    expect(rutaVolverSegura("/inbox")).toBe("/inbox");
  });
  it("rechaza redirecciones abiertas y rutas raras: vuelve a la bandeja", () => {
    for (const malo of [
      "https://malo.example/x",
      "//malo.example",
      "/\\malo.example",
      "javascript:alert(1)",
      "settings",
      "/login",
      "/login?volver=/x",
      "/register",
      "/a\nb",
      "/" + "a".repeat(300),
      "",
      null,
      undefined,
    ])
      expect(rutaVolverSegura(malo as string | null | undefined)).toBe("/inbox");
  });
  it("el enlace al panel es directo con sesión y pasa por el acceso sin ella", () => {
    expect(enlaceAlPanel("/settings/tokens", true)).toBe("/settings/tokens");
    expect(enlaceAlPanel("/settings/tokens", false)).toBe("/login?volver=%2Fsettings%2Ftokens");
  });
});

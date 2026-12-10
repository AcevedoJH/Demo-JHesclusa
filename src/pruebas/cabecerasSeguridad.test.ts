// @vitest-environment node
// Cabeceras de seguridad (CSP y compañía) definidas en `next.config.mjs`.
import { describe, expect, it } from "vitest";
import nextConfig, { cabecerasSeguridad, politicaCsp } from "../../next.config.mjs";

const cabecera = (n: string) =>
  (cabecerasSeguridad as { key: string; value: string }[]).find((h) => h.key === n)?.value;

describe("cabeceras de seguridad", () => {
  it("se aplican a todas las rutas", async () => {
    const reglas = await nextConfig.headers!();
    expect(reglas).toHaveLength(1);
    expect(reglas[0].source).toBe("/:path*");
    expect(reglas[0].headers).toBe(cabecerasSeguridad);
  });

  it("la CSP prohíbe marcos ajenos, plugins, <base> y formularios hacia fuera", () => {
    for (const d of [
      "default-src 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "connect-src 'self'",
    ])
      expect(politicaCsp).toContain(d);
    expect(cabecera("X-Frame-Options")).toBe("DENY");
  });

  it("no abre scripts a cualquier sitio: solo los nuestros y reCAPTCHA", () => {
    const scripts = politicaCsp.split("; ").find((x) => x.startsWith("script-src"))!;
    expect(scripts).toContain("'self'");
    expect(scripts).not.toMatch(/\*|https:(?!\/\/)/);
    const hosts = scripts.match(/https:\/\/[^\s]+/g) ?? [];
    expect(hosts.every((h) => /google\.com\/recaptcha|gstatic\.com\/recaptcha/.test(h))).toBe(true);
  });

  it("el resto de cabeceras básicas está", () => {
    expect(cabecera("X-Content-Type-Options")).toBe("nosniff");
    expect(cabecera("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(cabecera("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(cabecera("Permissions-Policy")).toContain("camera=()");
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

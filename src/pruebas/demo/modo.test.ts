/** Demo-mode guarantees: off by default, localhost only, nothing is sent, TOTP matches the RFC 6238 vectors. */
import { describe, expect, it } from "vitest";
import { leerConfiguracion } from "@/servidor/configuracion";
import { correosDelBuzon, EnviadorBuzonDemo } from "@/servidor/demo/buzon";
import { esModoDemo, exigirDireccionLocal } from "@/servidor/demo/modo";
import { codigoTotp } from "@/servidor/demo/totp";

describe("demo mode switch", () => {
  it("is off unless JHESCLUSA_DEMO is exactly 1", () => {
    expect(esModoDemo({})).toBe(false);
    expect(esModoDemo({ JHESCLUSA_DEMO: "true" })).toBe(false);
    expect(esModoDemo({ JHESCLUSA_DEMO: "1" })).toBe(true);
  });

  it("refuses to run on anything but localhost", () => {
    expect(() => exigirDireccionLocal("http://localhost:3000")).not.toThrow();
    expect(() => exigirDireccionLocal("http://127.0.0.1:3000")).not.toThrow();
    expect(() => exigirDireccionLocal("https://panel.example.com")).toThrow(/localhost/);
  });

  it("only the demo may serve plain http in production; the real service still requires https", () => {
    const base = { DATABASE_URL: "x", NODE_ENV: "production", APP_URL: "http://localhost:3000" };
    expect(() => leerConfiguracion(base)).toThrow(/https/);
    expect(() => leerConfiguracion({ ...base, JHESCLUSA_DEMO: "1" })).not.toThrow();
  });
});

describe("demo mailbox", () => {
  it("keeps messages instead of sending them (newest first)", async () => {
    const envio = new EnviadorBuzonDemo();
    await envio.enviar({ para: "a@demo.example", asunto: "one", texto: "1", tipo: "invitation" });
    const r = await envio.enviar({
      para: "b@demo.example",
      asunto: "two",
      texto: "2",
      tipo: "verify_email",
    });
    expect(r.entregado).toBe(true);
    expect(correosDelBuzon().map((c) => c.asunto)).toEqual(["two", "one"]);
  });
});

describe("demo TOTP", () => {
  // RFC 6238 appendix B, SHA-1, secret "12345678901234567890" (base32 below), 6 digits = last 6 of the 8-digit vectors.
  const SEMILLA = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  it("matches the RFC 6238 test vectors", () => {
    expect(codigoTotp(SEMILLA, 59_000)).toBe("287082");
    expect(codigoTotp(SEMILLA, 1_111_111_109_000)).toBe("081804");
    expect(codigoTotp(SEMILLA, 2_000_000_000_000)).toBe("279037");
  });
});

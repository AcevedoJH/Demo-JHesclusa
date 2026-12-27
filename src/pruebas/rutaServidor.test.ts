// Address of a server's page, normal and in the static export of the public demo.
import { afterEach, describe, expect, it, vi } from "vitest";
import { rutaServidor } from "@/lib/rutaServidor";

afterEach(() => vi.unstubAllEnvs());

describe("rutaServidor", () => {
  it("normally uses the server's own address", () => {
    expect(rutaServidor("s-nuevo")).toBe("/servers/s-nuevo");
    expect(rutaServidor("s-nuevo", "ntfy")).toBe("/servers/s-nuevo?modulo=ntfy");
  });

  it("in the static export, only the sample servers have their own page", () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_ESTATICA", "1");
    expect(rutaServidor("s-instagram")).toBe("/servers/s-instagram");
    expect(rutaServidor("s-nuevo")).toBe("/servers/view?id=s-nuevo");
    expect(rutaServidor("s-nuevo", "ntfy")).toBe("/servers/view?id=s-nuevo&modulo=ntfy");
  });
});

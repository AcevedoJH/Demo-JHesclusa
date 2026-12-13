// reCAPTCHA v3 en el navegador: solo carga el script de Google con la clave de sitio que da el Worker de formularios.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { obtenerTokenRecaptcha, reiniciarRecaptchaParaPruebas } from "@/lib/recaptcha";

const respuesta = (cuerpo: unknown, ok = true) =>
  Promise.resolve({ ok, json: () => Promise.resolve(cuerpo) } as Response);

describe("obtenerTokenRecaptcha (navegador)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_FORMS_URL", "https://forms.example");
    reiniciarRecaptchaParaPruebas();
    document.head.innerHTML = "";
    delete (window as { grecaptcha?: unknown }).grecaptcha;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sin clave de sitio no carga nada y devuelve undefined", async () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(respuesta({ recaptcha_site_key: null })));
    expect(await obtenerTokenRecaptcha("contact")).toBeUndefined();
    expect(document.head.querySelector("script")).toBeNull();
  });

  it("con clave: carga el script de Google solo entonces y pide el token de la acción", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(respuesta({ recaptcha_site_key: "CLAVE-DE-SITIO-DE-PRUEBA-123" })),
    );
    const execute = vi.fn().mockResolvedValue("TOKEN");
    (window as unknown as { grecaptcha: unknown }).grecaptcha = {
      ready: (f: () => void) => f(),
      execute,
    };
    const promesa = obtenerTokenRecaptcha("abuse");
    await vi.waitFor(() => expect(document.head.querySelector("script")).not.toBeNull());
    const s = document.head.querySelector("script")!;
    expect(s.src).toBe(
      "https://www.google.com/recaptcha/api.js?render=CLAVE-DE-SITIO-DE-PRUEBA-123",
    );
    s.onload?.(new Event("load"));
    expect(await promesa).toBe("TOKEN");
    expect(execute).toHaveBeenCalledWith("CLAVE-DE-SITIO-DE-PRUEBA-123", { action: "abuse" });
  });

  it("si el script no carga, devuelve undefined (el servidor decidirá: falla cerrado)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(respuesta({ recaptcha_site_key: "CLAVE-DE-SITIO-DE-PRUEBA-123" })),
    );
    const promesa = obtenerTokenRecaptcha("contact");
    await vi.waitFor(() => expect(document.head.querySelector("script")).not.toBeNull());
    document.head.querySelector("script")!.onerror?.(new Event("error"));
    expect(await promesa).toBeUndefined();
  });
});

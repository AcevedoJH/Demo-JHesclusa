// reCAPTCHA v3: el verificador del servidor falla CERRADO y el navegador solo carga el script con clave de sitio.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VerificadorRecaptchaV3 } from "@/servidor/formularios/antiSpam";
import { obtenerTokenRecaptcha, reiniciarRecaptchaParaPruebas } from "@/lib/recaptcha";

const respuesta = (cuerpo: unknown, ok = true) =>
  Promise.resolve({ ok, json: () => Promise.resolve(cuerpo) } as Response);

describe("VerificadorRecaptchaV3 (servidor)", () => {
  it("acepta un token bueno: éxito, puntuación suficiente y la acción esperada", async () => {
    const f = vi.fn().mockReturnValue(respuesta({ success: true, score: 0.9, action: "contact" }));
    const v = new VerificadorRecaptchaV3("secreto", f);
    expect(await v.verificar("tok", "contact", "1.2.3.4")).toBe(true);
    // Dirección FIJA de Google; el secreto y el token viajan en el cuerpo, nunca en la URL.
    expect(f.mock.calls[0]![0]).toBe("https://www.google.com/recaptcha/api/siteverify");
    expect(String((f.mock.calls[0]![0] as string).includes("tok"))).toBe("false");
    expect(String(f.mock.calls[0]![1].body)).toContain("response=tok");
  });

  it("falla cerrado: sin token, puntuación baja, acción distinta, éxito falso, error HTTP o red caída", async () => {
    const con = (r: Promise<Response>) => new VerificadorRecaptchaV3("s", () => r);
    expect(
      await con(respuesta({ success: true, score: 0.9, action: "contact" })).verificar(
        undefined,
        "contact",
        "ip",
      ),
    ).toBe(false);
    expect(
      await con(respuesta({ success: true, score: 0.9, action: "contact" })).verificar(
        "",
        "contact",
        "ip",
      ),
    ).toBe(false);
    expect(
      await con(respuesta({ success: true, score: 0.1, action: "contact" })).verificar(
        "t",
        "contact",
        "ip",
      ),
    ).toBe(false);
    expect(
      await con(respuesta({ success: true, score: 0.9, action: "abuse" })).verificar(
        "t",
        "contact",
        "ip",
      ),
    ).toBe(false);
    expect(await con(respuesta({ success: false })).verificar("t", "contact", "ip")).toBe(false);
    expect(await con(respuesta({}, false)).verificar("t", "contact", "ip")).toBe(false);
    expect(await con(Promise.reject(new Error("red"))).verificar("t", "contact", "ip")).toBe(false);
  });
});

describe("obtenerTokenRecaptcha (navegador)", () => {
  beforeEach(() => {
    reiniciarRecaptchaParaPruebas();
    document.head.innerHTML = "";
    delete (window as { grecaptcha?: unknown }).grecaptcha;
  });
  afterEach(() => vi.unstubAllGlobals());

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

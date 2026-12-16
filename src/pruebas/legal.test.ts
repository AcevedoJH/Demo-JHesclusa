// Pruebas del contenido legal y del registro de normas (reglas del doc 10, sección 15).
import { describe, expect, it } from "vitest";
import { NORMAS } from "@/contenido/normas";
import { CLAVES_LEGALES, contenidoLegal } from "@/contenido/legal";
import { TITULAR } from "@/configuracion/titular";

describe("registro de normas", () => {
  it("todas las direcciones son https y de fuentes oficiales (BOE o EUR-Lex)", () => {
    for (const [clave, norma] of Object.entries(NORMAS)) {
      const url = new URL(norma.url);
      expect(url.protocol, clave).toBe("https:");
      expect(["www.boe.es", "eur-lex.europa.eu"], clave).toContain(url.hostname);
    }
  });

  it("no hay direcciones repetidas", () => {
    const urls = Object.values(NORMAS).map((n) => n.url);
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe("páginas legales", () => {
  it("español e inglés tienen las mismas páginas, secciones y normas citadas", () => {
    const es = contenidoLegal("es");
    const en = contenidoLegal("en");
    for (const clave of CLAVES_LEGALES) {
      expect(en[clave].secciones.length, clave).toBe(es[clave].secciones.length);
      es[clave].secciones.forEach((seccion, i) => {
        expect(en[clave].secciones[i].normas, `${clave}[${i}]`).toEqual(seccion.normas);
      });
    }
  });

  it("toda norma citada existe en el registro", () => {
    for (const idioma of ["es", "en"] as const) {
      for (const clave of CLAVES_LEGALES) {
        for (const seccion of contenidoLegal(idioma)[clave].secciones) {
          for (const norma of seccion.normas) expect(NORMAS[norma]).toBeDefined();
        }
      }
    }
  });

  it("el aviso legal muestra los datos del titular desde la configuración", () => {
    const texto = contenidoLegal("es").aviso.secciones[0].texto;
    expect(texto).toContain(TITULAR.nombre);
    expect(texto).toContain(TITULAR.correoContacto);
  });

  it("el NIF y el domicilio salen solo de la configuración (no hay otro NIF escrito a mano)", () => {
    const todo = JSON.stringify(contenidoLegal("es")) + JSON.stringify(contenidoLegal("en"));
    const nifs = todo.match(/\b\d{8}[A-Z]\b/g) ?? [];
    for (const nif of nifs) expect(nif).toBe(TITULAR.nif);
  });
});

describe("reCAPTCHA en las páginas legales (el formulario ya no enlaza a Google)", () => {
  it("la política de privacidad, la de cookies y los términos lo mencionan, en español y en inglés", () => {
    for (const idioma of ["es", "en"] as const) {
      const legal = contenidoLegal(idioma);
      const texto = (clave: "privacidad" | "cookies" | "terminos") =>
        legal[clave].secciones.map((x) => `${x.titulo} ${x.texto}`).join(" ");
      expect(texto("privacidad"), `privacidad ${idioma}`).toMatch(/reCAPTCHA/);
      expect(texto("cookies"), `cookies ${idioma}`).toMatch(/_GRECAPTCHA/);
      expect(texto("terminos"), `terminos ${idioma}`).toMatch(/reCAPTCHA/);
    }
  });
});

describe("acceso con Google, Microsoft o GitHub en las páginas legales", () => {
  it("privacidad, cookies y términos lo explican, en español y en inglés, sin prometer Apple", () => {
    for (const idioma of ["es", "en"] as const) {
      const legal = contenidoLegal(idioma);
      const texto = (clave: "privacidad" | "cookies" | "terminos") =>
        legal[clave].secciones.map((x) => `${x.titulo} ${x.texto}`).join(" ");
      for (const clave of ["privacidad", "cookies", "terminos"] as const) {
        expect(texto(clave), `${clave} ${idioma}`).toMatch(/Google, Microsoft/);
        expect(texto(clave), `${clave} ${idioma}`).not.toMatch(/Apple/);
      }
      // La base jurídica de la política de privacidad debe estar a la vista.
      expect(texto("privacidad")).toMatch(/6\.1\.b|6\(1\)\(b\)/);
      // Decisión 2026-12-16: los proveedores aún no están activos y solo sirven para ENTRAR y VINCULAR; el
      // registro no los usa. Las tres páginas lo dicen, y la de cookies nombra la cookie técnica del proceso.
      for (const clave of ["privacidad", "cookies", "terminos"] as const) {
        expect(texto(clave), `${clave} ${idioma}`).toMatch(/próximamente|coming soon/);
      }
      expect(texto("privacidad")).toMatch(
        /registro sigue siendo solo por invitación|registration is still by invitation only/,
      );
      expect(texto("terminos")).toMatch(
        /no se puede crear una cuenta con un proveedor|cannot be created with a provider/,
      );
      expect(texto("cookies")).toMatch(/jah-social/);
      // Todo el almacenamiento del navegador que usa la app debe estar nombrado en la política de cookies.
      for (const clave of [
        "jah-a11y",
        "jah-ultima-actividad",
        "jah-motivo-salida",
        "jah-cc-sistema",
        "jah-cc-modo",
        "jah-bloqueo-login",
      ]) {
        expect(texto("cookies"), `${clave} ${idioma}`).toContain(clave);
      }
    }
  });
});

describe("requisitos del contenido para Instagram en los Términos (doc 34)", () => {
  it("están en español e inglés y repiten los límites que aplica la aplicación", async () => {
    const { LIMITES_MEDIO } = await import("@/lib/especificacionesInstagram");
    for (const idioma of ["es", "en"] as const) {
      const seccion = contenidoLegal(idioma).terminos.secciones.find((s) =>
        /Instagram/.test(s.titulo),
      );
      expect(seccion, idioma).toBeDefined();
      const texto = seccion?.texto ?? "";
      expect(texto).toContain(`${LIMITES_MEDIO.foto.pesoMaxMB} MB`);
      expect(texto).toContain(`${LIMITES_MEDIO.reel.pesoMaxMB} MB`);
      expect(texto).toContain(`${LIMITES_MEDIO.story.pesoMaxVideoMB} MB`);
      expect(texto).toContain(String(LIMITES_MEDIO.cuotaPublicaciones24h));
      expect(texto).toContain("https://");
      expect(texto).toContain(".jpg");
      expect(texto).toMatch(/Drive/);
    }
  });
});

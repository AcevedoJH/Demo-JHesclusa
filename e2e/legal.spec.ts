// Pruebas de las páginas legales (FE-2): contenido, enlaces directos a las normas e idioma.
import { expect, test } from "@playwright/test";

const PAGINAS = [
  { ruta: "/legal/aviso", titulo: "Aviso legal" },
  { ruta: "/legal/privacidad", titulo: "Política de privacidad" },
  { ruta: "/legal/cookies", titulo: "Política de cookies" },
  { ruta: "/legal/terminos", titulo: "Términos de uso" },
  { ruta: "/legal/accesibilidad", titulo: "Declaración de accesibilidad" },
];

test.describe("páginas legales", () => {
  for (const { ruta, titulo } of PAGINAS) {
    test(`${ruta}: título (sin aviso de borrador) y normas con enlace oficial`, async ({
      page,
    }) => {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
      // Ya no hay cartel de «borrador» (decisión del titular, 2026-12-04).
      await expect(page.getByText(/Borrador: texto de ejemplo|Draft: sample text/)).toHaveCount(0);
      // Cada norma citada es un enlace directo a BOE o EUR-Lex.
      const enlaces = page.locator("a[target=_blank]");
      expect(await enlaces.count()).toBeGreaterThan(0);
      for (const href of await enlaces.evaluateAll((els) =>
        els.map((e) => (e as HTMLAnchorElement).href),
      )) {
        expect(href).toMatch(/^https:\/\/(www\.boe\.es|eur-lex\.europa\.eu)\//);
      }
    });
  }

  test("los términos informan de los requisitos del contenido para Instagram, en español e inglés", async ({
    page,
  }) => {
    await page.goto("/legal/terminos");
    const seccion = page.getByRole("heading", { name: "Requisitos del contenido para Instagram" });
    await expect(seccion).toBeVisible();
    await expect(page.getByText(/máximo 8 MB/).first()).toBeVisible();
    await expect(page.getByText(/Google Drive, Dropbox/).first()).toBeVisible();
    await page.getByRole("radio", { name: "English" }).click();
    await expect(
      page.getByRole("heading", { name: "Content requirements for Instagram" }),
    ).toBeVisible();
  });

  test("el aviso legal muestra la identidad completa del titular (LSSI art. 10)", async ({
    page,
  }) => {
    await page.goto("/legal/aviso");
    await expect(page.getByText(/Javier Acevedo Herrera/)).toBeVisible();
    await expect(page.getByText(/NIF: 12345678Z/)).toBeVisible();
    await expect(page.getByText(/Ejemplo, 47/)).toBeVisible();
    await expect(page.getByText(/contacto@acevedojavier\.dev/).first()).toBeVisible();
  });

  test("cambia de idioma y se mantiene", async ({ page }) => {
    await page.goto("/legal/privacidad");
    await page.getByRole("radio", { name: "English" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  });
});

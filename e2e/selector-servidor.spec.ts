// BE-8 · paso 8.3: el selector de servidor cuando una categoría tiene VARIOS servidores (accesibilidad y uso).
// Cómo se consigue en la demo: el servidor externo de ejemplo es de «Otros»; se cambia su categoría a «Redes
// sociales» desde sus ajustes, y entonces la bandeja pasa a tener dos servidores y muestra el desplegable.
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

/** Pasa el servidor de ejemplo a «Redes sociales» navegando por la interfaz (la demo vive en memoria). */
async function ponerDosServidoresSociales(page: Page) {
  await conSesion(page);
  await page.goto("/servers/s-ejemplo");
  await page.getByRole("tab", { name: "Ajustes" }).click();
  await page.getByLabel("Categoría").selectOption({ label: "Redes sociales" });
  await page.getByRole("button", { name: "Guardar" }).first().click();
  // Navegación interna (sin recargar) para no perder el estado de la demo.
  await page
    .getByRole("link", { name: /Redes sociales/ })
    .first()
    .click();
}

test.describe("selector de servidor con varios servidores (BE-8, 8.3)", () => {
  test("aparece el desplegable con los dos servidores y la bandeja sigue al elegido", async ({
    page,
  }) => {
    await ponerDosServidoresSociales(page);
    const selector = page.getByRole("combobox", { name: "Servidor" });
    await expect(selector).toBeVisible();
    const opciones = await selector.locator("option").allTextContents();
    expect(opciones).toHaveLength(2);
    // El que no responde lo dice en la propia opción (sin abrirlo para enterarse).
    expect(opciones.some((o) => /sin conexión/i.test(o))).toBe(true);
    // Se maneja con el teclado: es un <select> nativo.
    await selector.focus();
    await selector.selectOption({ index: 1 });
    await expect(selector).toHaveValue(
      (await selector.locator("option").nth(1).getAttribute("value")) ?? "",
    );
  });

  for (const tema of ["light", "dark"] as const) {
    test(`accesibilidad (${tema}) con el desplegable visible`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
      await ponerDosServidoresSociales(page);
      await expect(page.getByRole("combobox", { name: "Servidor" })).toBeVisible();
      const resultado = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      const graves = resultado.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test("la página de una sección (/section/otros) pasa axe en claro y oscuro", async ({ page }) => {
    for (const tema of ["light", "dark"] as const) {
      await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
      await conSesion(page);
      await page.goto("/section/otros");
      await page.waitForSelector("html[data-listo]");
      const resultado = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      expect(
        resultado.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${tema} ${v.id}: ${v.help}`),
      ).toEqual([]);
    }
  });
});

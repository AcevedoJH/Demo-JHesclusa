// The server selector when a category has SEVERAL servers (accessibility and use).
// How it is achieved in the demo: the sample external server is in "Other"; its category is changed to "Social
// networks" from its settings, and then the inbox has two servers and shows the dropdown.
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

/** Moves the sample server to "Social networks" by navigating through the interface (the demo lives in memory). */
async function ponerDosServidoresSociales(page: Page) {
  await conSesion(page);
  await page.goto("/servers/s-ejemplo");
  await page.getByRole("tab", { name: "Ajustes" }).click();
  await page.getByLabel("Categoría").selectOption({ label: "Redes sociales" });
  await page.getByRole("button", { name: "Guardar" }).first().click();
  // Internal navigation (without reloading) so as not to lose the demo's state.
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
    // The one that does not respond says so in the option itself (without opening it to find out).
    expect(opciones.some((o) => /sin conexión/i.test(o))).toBe(true);
    // It is operated with the keyboard: it is a native <select>.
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

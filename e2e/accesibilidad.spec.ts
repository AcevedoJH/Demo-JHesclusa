// Accesibilidad (axe, WCAG 2.2 AA) de todas las pantallas públicas, en tema claro y oscuro.
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PANTALLAS = [
  "/login",
  "/register?i=demo-token",
  "/suspended?aviso=1",
  "/suspended?aviso=3",
  "/legal/aviso",
  "/legal/privacidad",
  "/legal/cookies",
  "/legal/terminos",
  "/no-existe",
];

for (const tema of ["light", "dark"] as const) {
  test.describe(`accesibilidad (${tema})`, () => {
    for (const ruta of PANTALLAS) {
      test(`${ruta}`, async ({ page }) => {
        // Se fija el tema guardado antes de cargar la página.
        await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
        await page.goto(ruta);
        await page.waitForSelector("html[data-listo]");
        const resultado = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
          .analyze();
        const graves = resultado.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );
        expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      });
    }
  });
}

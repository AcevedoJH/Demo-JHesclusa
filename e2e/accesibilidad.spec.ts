// Accesibilidad (axe, WCAG 2.2 AA) de todas las pantallas públicas, en tema claro y oscuro.
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

const PANTALLAS = [
  "/",
  "/docs",
  "/docs/como-funciona",
  "/aprender",
  "/aprender/conectar-claude-code",
  "/login",
  "/register?i=demo-token",
  "/suspended?estado=suspended",
  "/suspended?estado=blocked",
  "/legal/aviso",
  "/legal/privacidad",
  "/legal/cookies",
  "/legal/terminos",
  "/legal/accesibilidad",
  "/legal/denuncias",
  "/about",
  "/demo",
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

// Pantallas del panel (exigen sesión): se abre una sesión de ejemplo antes de cargar cada una.
const PANTALLAS_PANEL = [
  "/inbox",
  "/history",
  "/servers",
  "/catalog",
  "/settings/account",
  "/settings/preferences",
  "/settings/tokens",
  "/settings/privacy",
  "/admin/users",
  "/admin/invitations",
  "/admin/moderation",
];

for (const tema of ["light", "dark"] as const) {
  test.describe(`accesibilidad del panel (${tema})`, () => {
    for (const ruta of PANTALLAS_PANEL) {
      test(`${ruta}`, async ({ page }) => {
        await conSesion(page);
        await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
        await page.goto(ruta);
        await page.waitForSelector("html[data-listo]");
        await page.locator("#contenido").waitFor();
        const resultado = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
          .analyze();
        const graves = resultado.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );
        expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      });
    }

    test(`bandeja con el modal de rechazo abierto`, async ({ page }) => {
      await conSesion(page);
      await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
      await page.goto("/inbox");
      await page.getByRole("button", { name: "Rechazar", exact: true }).click();
      await page.getByRole("dialog").waitFor();
      const resultado = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      const graves = resultado.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });

    test(`bandeja: ventana de la papelera y pestaña Papelera`, async ({ page }) => {
      await conSesion(page);
      await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
      await page.goto("/inbox");
      const revisar = async () => {
        const r = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
          .analyze();
        return r.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.id}: ${v.help}`);
      };
      await page.getByRole("button", { name: "Enviar a la papelera" }).click();
      await page.getByRole("dialog").waitFor();
      expect(await revisar(), "ventana enviar").toEqual([]);
      await page.getByRole("dialog").getByRole("button", { name: "Enviar a la papelera" }).click();
      await page.getByRole("tab", { name: /Papelera/ }).click();
      await page.getByRole("button", { name: /3 ejercicios/ }).click();
      expect(await revisar(), "papelera").toEqual([]);
      await page.getByRole("button", { name: "Eliminar definitivamente" }).click();
      await page.getByRole("dialog").waitFor();
      expect(await revisar(), "ventana eliminar").toEqual([]);
    });
  });
}

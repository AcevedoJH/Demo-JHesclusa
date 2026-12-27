// Accessibility (axe, WCAG 2.2 AA) of all public screens, in light and dark theme.
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion, elegirAgente } from "./ayudas";

const NOMBRE_AGENTE = { "claude-code": "Claude Code", codex: "Codex", chatgpt: "ChatGPT" } as const;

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
        // The stored theme is set before the page loads.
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

// Panel screens (they require a session): a sample session is opened before loading each one.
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

    // OAuth consent screen: ChatGPT asks for access to a server. It is a public screen, but
    // with a session (otherwise it sends you to sign in), and it has no panel frame: we wait for its title.
    test(`consentimiento OAuth`, async ({ page }) => {
      await conSesion(page);
      await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
      await page.goto("/consent?client_id=https%3A%2F%2Fchatgpt.com%2Fc.json&state=s&resource=x");
      await page.getByRole("heading", { name: "Dar acceso a ChatGPT" }).waitFor();
      const resultado = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      const graves = resultado.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });

    // "Connect your agent" with each agent chosen: its steps on screen.
    for (const agente of ["claude-code", "codex", "chatgpt"] as const) {
      test(`conecta a tu agente: ${agente}`, async ({ page }) => {
        await conSesion(page);
        await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
        await page.goto("/settings/tokens");
        // ChatGPT is enabled once OAuth is known to be active: wait for the option to stop being disabled.
        await elegirAgente(page, NOMBRE_AGENTE[agente]);
        await page.getByTestId(`conectar-${agente}`).waitFor();
        const resultado = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
          .analyze();
        const graves = resultado.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );
        expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      });
    }

    // Connection session (token on screen + filled-in command): accessible and closed on purpose.
    test(`sesión de conexión con el token a la vista`, async ({ page }) => {
      await conSesion(page);
      await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
      await page.goto("/settings/tokens");
      await elegirAgente(page, "Claude Code");
      await page.getByRole("button", { name: "Crear token y generar mi comando" }).click();
      await page.getByTestId("sesion-token").waitFor();
      const resultado = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      const graves = resultado.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      // Escape does not close it; "Finish" asks for confirmation (the agent has not been seen connecting yet).
      await page.keyboard.press("Escape");
      await page.getByTestId("sesion-token").waitFor();
      await page.getByRole("button", { name: "Finalizar conexión", exact: true }).click();
      await page.getByRole("button", { name: "Sí, finalizar" }).click();
      await expect(page.getByTestId("sesion-token")).toHaveCount(0);
    });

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

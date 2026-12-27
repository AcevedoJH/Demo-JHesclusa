// End-to-end tests of help and contact with support.
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

test("la ayuda está en el menú y el buscador encuentra Claude Code con la palabra «claude»", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  await page.getByRole("link", { name: "Ayuda" }).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.getByLabel("Buscar en la ayuda").fill("claude");
  // "claude" appears in several guides; the first one is about connecting Claude Code (with several results it does not open
  // by itself: it opens with a click).
  await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(
    "Conectar tu agente (Claude Code y Codex)",
  );
  await page.getByRole("button", { name: /Conectar tu agente/ }).click();
  await expect(page.getByRole("button", { name: /Conectar tu agente/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
});

test("un usuario normal no encuentra ayuda de administración, aunque la busque", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/help");
  // "moderation" may appear in help for users (e.g. their account), but never the administration guide.
  await page.getByLabel("Buscar en la ayuda").fill("moderación");
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(page.getByText("Revisar casos de moderación")).toHaveCount(0);
  await page.getByLabel("Buscar en la ayuda").fill("invitar");
  await expect(page.getByText("Invitar a personas")).toHaveCount(0);
});

test("contacto con soporte: desde la ayuda, sin sesión también desde el pie, y se envía con acuse", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Contacto" }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await page.getByLabel("Asunto").fill("Una duda");
  await page.getByLabel("Mensaje").fill("¿Cómo conecto Claude Code?");
  await page.getByLabel("Tu correo").fill("yo@ejemplo.com");
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(page.locator(".alert.err")).toContainText("marcar que has leído y aceptas");
  await page.getByRole("checkbox", { name: /He leído y acepto/ }).check();
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(page.getByTestId("referencia-contacto")).toHaveText(/^SOP-[A-Z2-9]{6}$/);
});

test("contacto: preguntas frecuentes a la izquierda, formulario a la derecha y botón de volver", async ({
  page,
}) => {
  await page.goto("/contact");
  const faq = page.getByRole("heading", { level: 2, name: "Preguntas frecuentes" });
  const formulario = page.getByRole("heading", { level: 1, name: "Contactar con soporte" });
  expect((await faq.boundingBox())!.x).toBeLessThan((await formulario.boundingBox())!.x);
  await page.getByRole("link", { name: /Volver a JHesclusa/ }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("el pie lleva «Preguntas frecuentes», que se ven sin cuenta", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Preguntas frecuentes" }).click();
  await expect(page).toHaveURL(/\/faq$/);
  await page.getByRole("button", { name: /¿Qué es JHesclusa\?/ }).click();
  await expect(page.getByText(/Un panel para conectar y supervisar/)).toBeVisible();
});

test("servidores: se pueden abrir las herramientas de un servidor y cerrarlas con su botón", async ({
  page,
}) => {
  await conSesion(page);
  await page.goto("/servers");
  await page.getByRole("button", { name: "Explorar" }).first().click();
  await expect(page.getByRole("heading", { name: /Herramientas de/ })).toBeVisible();
  await page.getByRole("button", { name: /Cerrar las herramientas de/ }).click();
  await expect(page.getByRole("heading", { name: /Herramientas de/ })).toHaveCount(0);
});

for (const tema of ["light", "dark"] as const) {
  test(`accesibilidad (${tema}): ayuda y contacto`, async ({ page }) => {
    await conSesion(page, "user");
    await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
    const revisar = async () => {
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      return r.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.help}`);
    };
    await page.goto("/help");
    await page.getByRole("button", { name: /Tokens de gateway/ }).click();
    expect(await revisar(), "ayuda").toEqual([]);
    await page.goto("/contact");
    expect(await revisar(), "contacto").toEqual([]);
    await page.goto("/faq");
    expect(await revisar(), "faq").toEqual([]);
  });
}

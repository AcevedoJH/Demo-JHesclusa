// Buzón de avisos (BE-9, ADR-032): campana arriba a la derecha, numerito rojo, panel, accesibilidad y sin franjas.
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

test.describe("buzón de avisos", () => {
  test.beforeEach(async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
  });

  test("la campana cuenta los avisos, al abrirla se ven y se marcan como vistos", async ({
    page,
  }) => {
    // En la demo: 2FA sin activar, token de Instagram a 9 días y el servidor de ejemplo sin conexión → 3 avisos.
    const campana = page.getByRole("button", { name: "Avisos, 3 sin leer" });
    await expect(campana).toBeVisible();
    await expect(campana).toHaveAttribute("aria-expanded", "false");
    await campana.click();
    const panel = page.getByRole("region", { name: "Avisos" });
    await expect(panel.getByText(/verificación en dos pasos/)).toBeVisible();
    await expect(panel.getByText(/está caído desde/)).toBeVisible();
    await expect(panel.getByText(/caduca en/)).toContainText("9 días");
    // Vistos: el contador desaparece, pero los avisos siguen ahí.
    await expect(page.getByRole("button", { name: "Avisos", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    // Recargar: siguen vistos (se recuerda en el navegador) y no hay número.
    await page.reload();
    await expect(page.getByRole("button", { name: "Avisos", exact: true })).toBeVisible();
  });

  test("ya no hay franjas amarillas de 2FA ni de token sobre la bandeja", async ({ page }) => {
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toBeVisible();
    await expect(page.locator(".aviso-2fa")).toHaveCount(0);
    await expect(page.getByText(/caduca en/)).toHaveCount(0);
  });

  test("descartar quita el aviso y «Ver servidor» lleva a su página", async ({ page }) => {
    // Se espera a que lleguen los 3 avisos (el del token llega con la bandeja) antes de abrir.
    await page.getByRole("button", { name: "Avisos, 3 sin leer" }).click();
    const panel = page.getByRole("region", { name: "Avisos" });
    // El de servidor caído va el primero: se descarta el último (el del token) para seguir con «Ver servidor».
    await panel.getByRole("button", { name: "Descartar" }).last().click();
    await expect(panel.getByRole("listitem")).toHaveCount(2);
    await panel.getByRole("link", { name: "Ver servidor" }).click();
    await expect(page).toHaveURL(/\/servers\/s-ejemplo$/);
  });

  test("Escape cierra el panel y devuelve el foco a la campana", async ({ page }) => {
    const campana = page.getByRole("button", { name: /^Avisos/ });
    await campana.click();
    await expect(page.getByRole("region", { name: "Avisos" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: "Avisos" })).toHaveCount(0);
    await expect(campana).toBeFocused();
  });

  test("con «reducir movimiento» el número no se anima", async ({ browser }) => {
    const contexto = await browser.newContext({ reducedMotion: "reduce" });
    const pagina = await contexto.newPage();
    await conSesion(pagina);
    await pagina.goto("/inbox");
    const numero = pagina.locator(".campana-numero");
    await expect(numero).toBeVisible();
    await expect(numero).toHaveCSS("animation-name", "none");
    await contexto.close();
  });

  test("con movimiento normal el número hace un destello corto", async ({ page }) => {
    await expect(page.locator(".campana-numero")).toHaveCSS("animation-name", "campana-pulso");
  });
});

for (const tema of ["light", "dark"] as const) {
  test(`accesibilidad (${tema}): campana con el panel abierto`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
    await conSesion(page);
    await page.goto("/inbox");
    await page.getByRole("button", { name: /^Avisos/ }).click();
    await expect(page.getByRole("region", { name: "Avisos" })).toBeVisible();
    const resultado = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(
      resultado.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);
  });
}

// Pruebas de extremo a extremo de la cuenta suspendida o bloqueada (doc 11 §6 y §12).
// En modo demo la versión se fuerza con `?estado=suspended|blocked` (la pantalla ya no usa `?aviso=`).
import { expect, test } from "@playwright/test";

test.describe("cuenta suspendida", () => {
  test("suspendida: «suspendida temporalmente», con categoría y decisión humana; nunca «bloqueada»", async ({
    page,
  }) => {
    await page.goto("/suspended?estado=suspended");
    await expect(
      page.getByRole("heading", { name: "Cuenta suspendida temporalmente" }),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "Motivo de la decisión" })).toContainText(
      "Datos personales de terceros",
    );
    await expect(page.getByText(/Decisión tomada por una persona/)).toBeVisible();
    await expect(page.getByText("Cuenta bloqueada")).toHaveCount(0);
  });

  test("bloqueada: título propio tras la decisión de una persona", async ({ page }) => {
    await page.goto("/suspended?estado=blocked");
    await expect(page.getByRole("heading", { name: "Cuenta bloqueada" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Motivo de la decisión" })).toContainText(
      "Estafa / phishing",
    );
  });

  test("se envía la declaración para la revisión humana", async ({ page }) => {
    await page.goto("/suspended?estado=suspended");
    await page.getByRole("button", { name: "Enviar a revisión humana" }).click();
    await expect(page.locator(".alert.err")).toContainText("Escribe tu declaración");
    await page.getByLabel("Tu declaración").fill("Fue un error; ya lo he corregido.");
    await page.getByRole("button", { name: "Enviar a revisión humana" }).click();
    await expect(page.getByText(/Hemos recibido tu declaración/)).toBeVisible();
  });
});

// Pruebas de extremo a extremo de la cuenta suspendida (FE-2).
import { expect, test } from "@playwright/test";

test.describe("cuenta suspendida", () => {
  test("avisos 1 y 2: «suspendida temporalmente», nunca «bloqueada»", async ({ page }) => {
    for (const aviso of [1, 2]) {
      await page.goto(`/suspended?aviso=${aviso}`);
      await expect(
        page.getByRole("heading", { name: "Cuenta suspendida temporalmente" }),
      ).toBeVisible();
      await expect(
        page.getByRole("img", { name: new RegExp(`Aviso ${aviso} de 3`) }),
      ).toBeVisible();
      await expect(page.getByText("Cuenta bloqueada")).toHaveCount(0);
    }
  });

  test("aviso 3: bloqueo tras revisión humana", async ({ page }) => {
    await page.goto("/suspended?aviso=3");
    await expect(page.getByRole("heading", { name: "Cuenta bloqueada" })).toBeVisible();
  });

  test("se envía la declaración para la revisión humana", async ({ page }) => {
    await page.goto("/suspended?aviso=1");
    await page.getByRole("button", { name: "Enviar a revisión humana" }).click();
    await expect(page.locator(".alert.err")).toContainText("Escribe tu declaración");
    await page.getByLabel("Tu declaración").fill("Fue un error; ya lo he corregido.");
    await page.getByLabel("Correo de contacto").fill("ana@ejemplo.com");
    await page.getByRole("button", { name: "Enviar a revisión humana" }).click();
    await expect(page.getByText(/Hemos recibido tu declaración/)).toBeVisible();
  });
});

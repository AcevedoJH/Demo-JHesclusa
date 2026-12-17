// Pruebas de extremo a extremo del registro con invitación (FE-2).
import { expect, test, type Page } from "@playwright/test";

const ENLACE = "/register?i=demo-token";
const CODIGO = "JAH-7K4Q-9M2X";

/** Rellena el formulario con datos válidos; se puede cambiar el código o la fecha. */
async function rellenar(page: Page, extra: { codigo?: string; nacimiento?: string } = {}) {
  await page.getByLabel("Código de invitación").fill(extra.codigo ?? CODIGO);
  await page.getByLabel("Contraseña", { exact: true }).fill("una-clave-muy-larga");
  await page.getByLabel("Repite la contraseña", { exact: true }).fill("una-clave-muy-larga");
  await page
    .getByLabel("Fecha de nacimiento", { exact: true })
    .fill(extra.nacimiento ?? "1990-01-01");
  await page.getByLabel("Nombre completo", { exact: true }).fill("Ana López García");
  await page.getByLabel("Nombre de usuario", { exact: true }).fill("ana");
  await page.getByLabel(/Declaro que tengo 18 años/).check();
  await page.getByLabel(/Declaro que mi correo electrónico y mi nombre completo/).check();
  await page.getByLabel(/He leído y acepto/).check();
}

test.describe("registro con invitación", () => {
  test("el token se quita de la dirección y el correo queda fijado", async ({ page }) => {
    await page.goto(ENLACE);
    await expect(page.getByLabel("Correo electrónico", { exact: true })).toHaveValue(
      "invitada@ejemplo.com",
    );
    await expect(page.getByLabel("Correo electrónico", { exact: true })).toHaveAttribute(
      "readonly",
      "",
    );
    // El token ya no está en la barra de direcciones (no queda en el historial).
    await expect(page).toHaveURL(/\/register$/);
  });

  test("sin enlace de invitación se explica y no se puede completar", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByText(/necesitas el enlace de invitación/i)).toBeVisible();
  });

  test("flujo correcto: crea la cuenta y vuelve al acceso con un aviso", async ({ page }) => {
    await page.goto(ENLACE);
    await expect(page.getByLabel("Correo electrónico", { exact: true })).toHaveValue(
      "invitada@ejemplo.com",
    );
    await rellenar(page);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(/Cuenta creada/)).toBeVisible();
  });

  test("un código incorrecto da un mensaje neutro y tras 5 intentos se bloquea", async ({
    page,
  }) => {
    await page.goto(ENLACE);
    await expect(page.getByLabel("Correo electrónico", { exact: true })).toHaveValue(
      "invitada@ejemplo.com",
    );
    await rellenar(page, { codigo: "JAH-MALO" });
    const alerta = page.locator(".alert.err");
    for (const restantes of [4, 3, 2, 1]) {
      await page.getByRole("button", { name: "Crear cuenta" }).click();
      await expect(alerta).toContainText("Invitación o código no válidos");
      await expect(alerta).toContainText(`Intentos restantes: ${restantes}`);
    }
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(alerta).toContainText("la invitación se ha bloqueado");
    await expect(page.getByRole("button", { name: "Crear cuenta" })).toBeDisabled();
  });

  test("un menor de 18 años no puede registrarse", async ({ page }) => {
    await page.goto(ENLACE);
    await expect(page.getByLabel("Correo electrónico", { exact: true })).toHaveValue(
      "invitada@ejemplo.com",
    );
    const anio = new Date().getFullYear() - 10;
    await rellenar(page, { nacimiento: `${anio}-01-01` });
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.locator(".alert.err")).toContainText("solo para mayores de 18 años");
  });

  test("los enlaces a términos y privacidad abren las páginas legales", async ({ page }) => {
    await page.goto(ENLACE);
    const enlace = page.getByRole("link", { name: "Términos de uso" }).first();
    await expect(enlace).toHaveAttribute("href", "/legal/terminos");
  });
});

// Pruebas de extremo a extremo de la pantalla de acceso (FE-1).
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("pantalla de acceso", () => {
  test("se ve completa y no da errores de consola", async ({ page }) => {
    const errores: string[] = [];
    page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
    page.on("pageerror", (e) => errores.push(e.message));

    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
    await expect(page.getByLabel("Correo electrónico", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: /legal|Enlaces/i }).first()).toBeVisible();
    expect(errores).toEqual([]);
  });

  test("el tema elegido se mantiene al recargar y no parpadea", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("radio", { name: "Oscuro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    // El atributo ya está puesto desde el primer momento (script de arranque).
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("el idioma elegido se mantiene al recargar", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("radio", { name: "English" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("los enlaces del pie y el de crear cuenta llevan a páginas reales; lo desconocido da 404", async ({
    page,
  }) => {
    for (const ruta of [
      "/legal/aviso",
      "/legal/privacidad",
      "/legal/cookies",
      "/legal/terminos",
      "/register",
    ]) {
      const respuesta = await page.goto(ruta);
      expect(respuesta?.status(), ruta).toBe(200);
    }
    const desconocida = await page.goto("/legal/inventada");
    expect(desconocida?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });

  test("la galería de componentes no existe en producción", async ({ page }) => {
    const respuesta = await page.goto("/dev/componentes");
    expect(respuesta?.status()).toBe(404);
  });

  test("no tiene problemas de accesibilidad graves (axe)", async ({ page }) => {
    await page.goto("/login");
    const resultado = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    const graves = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test("con 2FA activado la contraseña sola no entra: pide el código y es accesible (axe)", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico", { exact: true }).fill("doble@ejemplo.com");
    await page.getByLabel("Contraseña", { exact: true }).fill("una-clave-larga-1");
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Verificación en dos pasos" })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    const resultado = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(
      resultado.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);
    // Un código malo no entra; el bueno sí.
    await page.getByLabel("Código de 6 dígitos").fill("000000");
    await page.getByRole("button", { name: "Verificar y entrar" }).click();
    await expect(page.locator(".alert.err")).toContainText("El código no es correcto");
    await page.getByLabel("Código de 6 dígitos").fill("123456");
    await page.getByRole("button", { name: "Verificar y entrar" }).click();
    await expect(page).toHaveURL(/\/inbox$/);
  });
});

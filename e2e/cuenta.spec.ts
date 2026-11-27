// Pruebas de extremo a extremo de «Mi cuenta y privacidad» (doc 20 §3).
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

test("cualquier persona con sesión entra en Mi cuenta (también un usuario normal)", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { level: 1, name: "Mi cuenta y privacidad" }),
  ).toBeVisible();
  await expect(page.getByText("usuario@ejemplo.com", { exact: false }).first()).toBeVisible();
});

test("activar el 2FA y ver los códigos de recuperación una sola vez", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/account");
  await page.getByRole("button", { name: "Activar" }).click();
  const modal = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
  await expect(modal.getByTestId("clave-2fa")).toHaveText("JBSWY3DPEHPK3PXP");
  await modal.getByLabel("Código de 6 dígitos").fill("123456");
  await modal.getByRole("button", { name: "Verificar y activar" }).click();
  await expect(modal.getByTestId("codigos-recuperacion").getByRole("listitem")).toHaveCount(10);
  await modal.getByRole("button", { name: "Hecho" }).click();
  await expect(page.getByText("Activada", { exact: true })).toBeVisible();
  await expect(page.getByTestId("codigos-recuperacion")).toHaveCount(0);
});

test("programar y cancelar la baja de la cuenta", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/account");
  await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
  const modal = page.getByRole("dialog", { name: "Borrar mi cuenta" });
  await modal.getByRole("checkbox").check();
  await modal.getByLabel("Contraseña").fill("mi-clave");
  await modal.getByRole("button", { name: "Programar la baja" }).click();
  await expect(
    page.getByText(/Baja programada: tu cuenta y tus datos se eliminarán el/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar la baja" }).click();
  await expect(page.getByText(/Baja programada:/)).toHaveCount(0);
});

test("descargar mis datos genera un JSON sin secretos", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/account");
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descargar mis datos (JSON)" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toBe("mis-datos-jahesclusa.json");
  const texto = await (await import("node:fs/promises")).readFile(await descarga.path(), "utf8");
  expect(texto).toContain("usuario@ejemplo.com");
  expect(texto).not.toMatch(/jah_ejemplo_|password|secreto|Bearer/i);
});

test("el titular no puede desactivar el 2FA", async ({ page }) => {
  await conSesion(page);
  await page.goto("/account");
  await page.getByRole("button", { name: "Activar" }).click();
  const modal = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
  await expect(modal.getByTestId("clave-2fa")).toHaveText("JBSWY3DPEHPK3PXP");
  await modal.getByLabel("Código de 6 dígitos").fill("123456");
  await modal.getByRole("button", { name: "Verificar y activar" }).click();
  await modal.getByRole("button", { name: "Hecho" }).click();
  await expect(page.getByRole("button", { name: "Desactivar" })).toBeDisabled();
});

for (const tema of ["light", "dark"] as const) {
  test(`accesibilidad (${tema}): Mi cuenta y sus ventanas`, async ({ page }) => {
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
    await page.goto("/account");
    await expect(page.getByRole("heading", { name: "Mis datos" })).toBeVisible();
    expect(await revisar(), "pantalla").toEqual([]);
    for (const [boton, ventana] of [
      ["Cambiar correo", "Cambiar correo"],
      ["Cambiar contraseña", "Cambiar contraseña"],
      ["Activar", "Activar la verificación en dos pasos"],
      ["Borrar mi cuenta", "Borrar mi cuenta"],
    ] as const) {
      await page.getByRole("button", { name: boton, exact: true }).click();
      await page.getByRole("dialog", { name: ventana }).waitFor();
      expect(await revisar(), ventana).toEqual([]);
      await page.keyboard.press("Escape");
    }
  });
}

// Pruebas de extremo a extremo de «Ajustes → Mi cuenta» y «Privacidad y datos» (doc 20 §3).
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

test("cualquier persona con sesión entra en Mi cuenta (también un usuario normal)", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/settings/account");
  await expect(page.getByRole("heading", { level: 1, name: "Mi cuenta" })).toBeVisible();
  await expect(page.getByText("usuario@ejemplo.com", { exact: false }).first()).toBeVisible();
});

test("activar el 2FA y ver los códigos de recuperación una sola vez", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/settings/account");
  // El 2FA es un interruptor: al encenderlo se elige el método (aplicación) y después se confirma.
  await page.getByRole("switch", { name: "Verificación en dos pasos" }).click();
  const modal = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
  await modal.getByRole("button", { name: "Aplicación autenticadora (recomendada)" }).click();
  // Primero la contraseña (reautenticación); después aparece la clave y el código.
  await modal.getByLabel("Contraseña", { exact: true }).fill("mi-clave");
  await modal.getByRole("button", { name: "Continuar" }).click();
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
  await page.goto("/settings/privacy");
  await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
  const modal = page.getByRole("dialog", { name: "Borrar mi cuenta" });
  await modal.getByRole("checkbox").check();
  await modal.getByLabel("Contraseña", { exact: true }).fill("mi-clave");
  await modal.getByRole("button", { name: "Programar la baja" }).click();
  await expect(
    page.getByText(/Baja programada: tu cuenta y tus datos se eliminarán el/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar la baja" }).click();
  await expect(page.getByText(/Baja programada:/)).toHaveCount(0);
});

test("descargar mis datos genera un JSON sin secretos", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/settings/privacy");
  // Primero se ven los datos en una vista previa; desde ahí se descargan (JSON o CSV).
  await page.getByRole("button", { name: "Ver y descargar mis datos (JSON o CSV)" }).click();
  const vista = page.getByRole("dialog", { name: "Vista previa de tus datos" });
  await expect(vista.getByTestId("vista-datos")).toContainText("usuario@ejemplo.com");
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    vista.getByRole("button", { name: "Descargar JSON" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toBe("mis-datos-jhesclusa.json");
  const texto = await (await import("node:fs/promises")).readFile(await descarga.path(), "utf8");
  expect(texto).toContain("usuario@ejemplo.com");
  expect(texto).not.toMatch(/jah_ejemplo_|password|secreto|Bearer/i);
});

test("el titular no puede desactivar el 2FA", async ({ page }) => {
  await conSesion(page);
  await page.goto("/settings/account");
  // Al titular solo se le permite la aplicación: el interruptor va directo a la contraseña.
  await page.getByRole("switch", { name: "Verificación en dos pasos" }).click();
  const modal = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
  // Primero la contraseña (reautenticación); después aparece la clave y el código.
  await modal.getByLabel("Contraseña", { exact: true }).fill("mi-clave");
  await modal.getByRole("button", { name: "Continuar" }).click();
  await expect(modal.getByTestId("clave-2fa")).toHaveText("JBSWY3DPEHPK3PXP");
  await modal.getByLabel("Código de 6 dígitos").fill("123456");
  await modal.getByRole("button", { name: "Verificar y activar" }).click();
  await modal.getByRole("button", { name: "Hecho" }).click();
  await expect(page.getByRole("switch", { name: "Verificación en dos pasos" })).toBeDisabled();
});

for (const tema of ["light", "dark"] as const) {
  test(`accesibilidad (${tema}): Mi cuenta, Privacidad y sus ventanas`, async ({ page }) => {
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
    // Mi cuenta (correo, contraseña, 2FA) y Privacidad y datos (borrar la cuenta), cada una en su página.
    for (const [ruta, titulo, ventanas] of [
      [
        "/settings/account",
        "Seguridad",
        [
          ["Cambiar correo", "Cambiar correo"],
          ["Cambiar contraseña", "Cambiar contraseña"],
          ["Verificación en dos pasos", "Activar la verificación en dos pasos"],
        ],
      ],
      ["/settings/privacy", "Mis datos", [["Borrar mi cuenta", "Borrar mi cuenta"]]],
    ] as const) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: titulo, exact: true })).toBeVisible();
      expect(await revisar(), ruta).toEqual([]);
      for (const [boton, ventana] of ventanas) {
        // El 2FA es un interruptor (role="switch"); el resto, botones.
        await page
          .getByRole(boton === "Verificación en dos pasos" ? "switch" : "button", {
            name: boton,
            exact: true,
          })
          .click();
        await page.getByRole("dialog", { name: ventana }).waitFor();
        expect(await revisar(), ventana).toEqual([]);
        await page.keyboard.press("Escape");
      }
    }
  });
}

test("Ajustes es un menú desplegable con 4 páginas y las direcciones antiguas redirigen", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  const grupo = page.getByRole("button", { name: "Ajustes", exact: true });
  await expect(grupo).toHaveAttribute("aria-expanded", "false");
  await grupo.click();
  await expect(grupo).toHaveAttribute("aria-expanded", "true");
  for (const [enlace, titulo] of [
    ["Preferencias", "Preferencias"],
    ["Tokens y conexión", "Tokens y conexión"],
    ["Privacidad y datos", "Privacidad y datos"],
    ["Mi cuenta", "Mi cuenta"],
  ] as const) {
    await page.getByRole("link", { name: enlace, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
    await expect(page.getByRole("link", { name: enlace, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  // Las direcciones antiguas siguen funcionando.
  for (const antigua of ["/account", "/settings"]) {
    await page.goto(antigua);
    await expect(page).toHaveURL(/\/settings\/account$/);
  }
});

test("mis declaraciones: se ven con su motivo y estado, y el registro se exporta entero", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/settings/privacy");
  await expect(page.getByText("mcp.ejemplo.org")).toBeVisible();
  await expect(page.getByText("Alta del servidor").first()).toBeVisible();
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar todo el registro" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toBe("mis-declaraciones-jhesclusa.json");
  const texto = await (await import("node:fs/promises")).readFile(await descarga.path(), "utf8");
  expect(JSON.parse(texto).declarations.length).toBeGreaterThan(0);
});

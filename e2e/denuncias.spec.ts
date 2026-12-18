// End-to-end tests of the public reports channel (without signing in).
import { expect, test } from "@playwright/test";

test("sin sesión: se llega desde el pie de página y se envía una denuncia con su acuse", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Denuncias" }).click();
  await expect(page).toHaveURL(/\/legal\/denuncias$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Notificar contenido ilícito" }),
  ).toBeVisible();
  await page.getByLabel("¿Qué contenido es?").fill("Una publicación con datos de un tercero");
  await page.getByLabel(/¿Dónde está\?/).fill("https://ejemplo.org/p/1");
  await page.getByLabel("¿Por qué crees que es ilícito?").fill("Publica un DNI sin consentimiento");
  await page.getByRole("checkbox", { name: /Declaro de buena fe/ }).check();
  await page.getByRole("checkbox", { name: /He leído y acepto/ }).check();
  // Without name or email it is not sent (DSA art. 16.2.c)…
  await page.getByRole("button", { name: "Enviar notificación" }).click();
  await expect(page.locator(".alert.err")).toContainText("tu nombre y tu correo");
  // …with them, it is.
  await page.getByLabel("Tu nombre", { exact: true }).fill("Ana Pérez");
  await page.getByLabel("Tu correo", { exact: true }).fill("ana@ejemplo.com");
  await page.getByRole("button", { name: "Enviar notificación" }).click();
  await expect(page.getByTestId("referencia-denuncia")).toHaveText(/^DEN-[A-Z2-9]{6}$/);
  // The anti-spam honeypot field is neither visible nor focusable with the keyboard.
  await page.getByRole("button", { name: "Enviar otra notificación" }).click();
  await expect(page.getByLabel("Web (déjalo vacío)")).not.toBeInViewport();
});

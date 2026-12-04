// Pruebas de extremo a extremo del canal público de denuncias (sin iniciar sesión).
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
  // Sin nombre ni correo no se envía (DSA art. 16.2.c)…
  await page.getByRole("button", { name: "Enviar notificación" }).click();
  await expect(page.locator(".alert.err")).toContainText("tu nombre y tu correo");
  // …con ellos, sí.
  await page.getByLabel("Tu nombre", { exact: true }).fill("Ana Pérez");
  await page.getByLabel("Tu correo", { exact: true }).fill("ana@ejemplo.com");
  await page.getByRole("button", { name: "Enviar notificación" }).click();
  await expect(page.getByTestId("referencia-denuncia")).toHaveText(/^DEN-[A-Z2-9]{6}$/);
  // El campo trampa anti-spam no es visible ni se puede enfocar con el teclado.
  await page.getByRole("button", { name: "Enviar otra notificación" }).click();
  await expect(page.getByLabel("Web (déjalo vacío)")).not.toBeInViewport();
});

// Menú lateral colapsable (solo pantallas anchas): se abre al pasar el ratón y se puede fijar.
import { expect, test } from "@playwright/test";
import { conSesion } from "./ayudas";

test("contraer el menú deja una columna estrecha de iconos; al pasar el ratón se abre encima y al quitarlo se cierra", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  const menu = page.locator("#barra-lateral");
  expect((await menu.boundingBox())!.width).toBeGreaterThan(200);
  await page.getByRole("button", { name: "Contraer el menú" }).click();
  await page.mouse.move(700, 400); // fuera del menú
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeLessThan(100);
  // El contenido no se mueve al abrir el menú con el ratón (se abre encima).
  const antes = (await page.locator("#contenido").boundingBox())!.x;
  await menu.hover();
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeGreaterThan(200);
  expect((await page.locator("#contenido").boundingBox())!.x).toBe(antes);
  await page.mouse.move(700, 400);
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeLessThan(100);
});

test("volver a pulsar la flecha fija el menú abierto y se recuerda al recargar", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  await page.getByRole("button", { name: "Contraer el menú" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Mantener el menú abierto" })).toBeVisible();
  await page.getByRole("button", { name: "Mantener el menú abierto" }).click();
  await page.mouse.move(700, 400);
  await expect
    .poll(async () => (await page.locator("#barra-lateral").boundingBox())!.width)
    .toBeGreaterThan(200);
});

test("con el teclado también se abre: el foco dentro del menú lo expande", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  await page.getByRole("button", { name: "Contraer el menú" }).click();
  await page.mouse.move(700, 400);
  // Primero se espera a que esté realmente colapsado y después se entra con el foco.
  await expect
    .poll(async () => (await page.locator("#barra-lateral").boundingBox())!.width)
    .toBeLessThan(100);
  // Con varias pruebas en paralelo, esta página debe ser la activa para que el navegador le dé el foco.
  await page.bringToFront();
  await page.getByRole("link", { name: /Historial/ }).focus();
  await expect
    .poll(async () => (await page.locator("#barra-lateral").boundingBox())!.width)
    .toBeGreaterThan(200);
});

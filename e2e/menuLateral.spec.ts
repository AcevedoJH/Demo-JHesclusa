// Menú lateral colapsable (solo pantallas anchas): colapsado deja solo iconos, el contenido ocupa
// todo el ancho y NO se abre al pasar el ratón; la doble flecha lo abre o lo cierra.
import { expect, test } from "@playwright/test";
import { conSesion } from "./ayudas";

const ancho = async (page: import("@playwright/test").Page, selector: string) =>
  Math.round((await page.locator(selector).boundingBox())!.width);

test("al colapsar, el menú queda en iconos y el contenido ocupa todo el ancho que queda", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  expect(await ancho(page, "#barra-lateral")).toBeGreaterThan(200);
  const anchoContenidoAbierto = await ancho(page, "#contenido");
  await page.getByRole("button", { name: "Contraer el menú" }).click();
  await expect.poll(() => ancho(page, "#barra-lateral")).toBeLessThan(100);
  // El contenido se ensancha (toma el sitio del menú) y empieza justo a la derecha de los iconos.
  await expect.poll(() => ancho(page, "#contenido")).toBeGreaterThan(anchoContenidoAbierto + 100);
  const menu = (await page.locator("#barra-lateral").boundingBox())!;
  const contenido = (await page.locator("#contenido").boundingBox())!;
  expect(contenido.x).toBeGreaterThanOrEqual(menu.x + menu.width - 1);
});

test("colapsado NO se abre al pasar el ratón: los iconos se pulsan tal cual", async ({ page }) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  await page.getByRole("button", { name: "Contraer el menú" }).click();
  await expect.poll(() => ancho(page, "#barra-lateral")).toBeLessThan(100);
  const xAntes = (await page.locator("#contenido").boundingBox())!.x;
  await page.locator("#barra-lateral").hover();
  await page.waitForTimeout(400);
  expect(await ancho(page, "#barra-lateral")).toBeLessThan(100);
  expect((await page.locator("#contenido").boundingBox())!.x).toBe(xAntes);
  // Cada icono tiene su nombre al dejar el ratón encima y se pulsa directamente.
  const historial = page.getByRole("link", { name: /Historial/ });
  await expect(historial).toHaveAttribute("title", "Historial");
  await historial.click();
  await expect(page).toHaveURL(/\/history$/);
  expect(await ancho(page, "#barra-lateral")).toBeLessThan(100);
});

test("la doble flecha vuelve a abrir el menú y el estado se recuerda al recargar", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  await page.getByRole("button", { name: "Contraer el menú" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Abrir el menú" })).toBeVisible();
  expect(await ancho(page, "#barra-lateral")).toBeLessThan(100);
  await page.getByRole("button", { name: "Abrir el menú" }).click();
  await expect.poll(() => ancho(page, "#barra-lateral")).toBeGreaterThan(200);
  await expect(page.getByRole("button", { name: "Contraer el menú" })).toBeVisible();
});

// "Connect your agent" on mobile: the dropdown lists open right below their button and inside the screen.
import { expect, test } from "@playwright/test";
import { conSesion, elegirAgente } from "./ayudas";

test.use({ viewport: { width: 390, height: 800 } });

for (const id of ["ca-servidor", "ca-agente"]) {
  test(`móvil: la lista de #${id} sale justo debajo y dentro de la pantalla`, async ({ page }) => {
    await conSesion(page);
    await page.goto("/settings/tokens");
    const boton = page.locator(`#${id}`);
    await boton.scrollIntoViewIfNeeded();
    await boton.click();
    const lista = page.getByRole("listbox");
    await expect(lista).toBeVisible();
    // Wait for any scrolling to finish before measuring (button and list at once).
    await page.waitForTimeout(500);
    const b = (await boton.boundingBox())!;
    const l = (await lista.boundingBox())!;
    // Inside the screen horizontally and aligned with the button; right below it.
    expect(l.x).toBeGreaterThanOrEqual(0);
    expect(l.x + l.width).toBeLessThanOrEqual(390);
    expect(Math.abs(l.x - b.x)).toBeLessThan(2);
    expect(Math.abs(l.width - b.width)).toBeLessThan(2);
    expect(l.y).toBeGreaterThanOrEqual(b.y + b.height);
    expect(l.y - (b.y + b.height)).toBeLessThan(12);
    await page.keyboard.press("Escape");
    await expect(lista).toHaveCount(0);
  });
}

test("móvil: todo el asistente cabe en el ancho (sin desplazamiento horizontal)", async ({
  page,
}) => {
  await conSesion(page);
  await page.goto("/settings/tokens");
  await elegirAgente(page, "Codex");
  await page.getByTestId("conectar-codex").waitFor();
  const [ancho, vista] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
  ]);
  expect(ancho).toBeLessThanOrEqual(vista);
});

test("móvil: «Finalizar conexión» sin conexión detectada avisa donde está el botón, sin saltar al principio", async ({
  page,
}) => {
  await conSesion(page);
  await page.goto("/settings/tokens");
  await elegirAgente(page, "Claude Code");
  await page.getByRole("button", { name: "Crear token y generar mi comando" }).click();
  await page.getByTestId("sesion-token").waitFor();
  const finalizar = page.getByRole("button", { name: "Finalizar conexión", exact: true });
  await finalizar.scrollIntoViewIfNeeded();
  const antes = (await finalizar.boundingBox())!;
  await finalizar.click();
  const aviso = page.getByTestId("sesion-confirmar");
  await expect(aviso).toBeVisible();
  await page.waitForTimeout(800); // the smooth scroll finishes
  const despues = (await aviso.boundingBox())!;
  // The notice is FULLY in view and the scroll did not jump to the top of the window: it stays at the bottom.
  expect(despues.y).toBeGreaterThan(0);
  expect(despues.y + despues.height).toBeLessThanOrEqual(800);
  expect(antes.y).toBeGreaterThan(200);
  expect(despues.y).toBeGreaterThan(200);

  // And both buttons on mobile: "Finish" on top and "Cancel this token…" below, both in view.
  await page.getByRole("button", { name: "Seguir conectando" }).click();
  const fin = (await finalizar.boundingBox())!;
  const cancelar = (await page.getByTestId("sesion-cancelar").boundingBox())!;
  expect(cancelar.y).toBeGreaterThan(fin.y);
  // Well apart (more than 24 px between one edge and the other) to avoid accidental taps.
  expect(cancelar.y - (fin.y + fin.height)).toBeGreaterThan(24);
});

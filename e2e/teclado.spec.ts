// FE-6 · Teclado y foco: ventanas con trampa de foco que devuelven el foco, indicador de foco
// visible, temas de ayuda y menú operables solo con el teclado.
import { expect, test } from "@playwright/test";
import { conSesion } from "./ayudas";

test("una ventana atrapa el foco, Escape la cierra y el foco vuelve al botón que la abrió", async ({
  page,
}) => {
  await conSesion(page);
  await page.goto("/servers");
  const abrir = page.getByRole("button", { name: "+ Añadir servidor" });
  await abrir.focus();
  await page.keyboard.press("Enter");
  const ventana = page.getByRole("dialog", { name: "Añadir servidor MCP" });
  await expect(ventana).toBeVisible();
  // Tabulando muchas veces el foco nunca sale de la ventana (ni hacia delante ni hacia atrás).
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    expect(await ventana.evaluate((v) => v.contains(document.activeElement))).toBe(true);
  }
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await ventana.evaluate((v) => v.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(ventana).toBeHidden();
  await expect(abrir).toBeFocused();
});

test("el foco del teclado se ve: botones, enlaces y campos tienen contorno al enfocarlos con Tab", async ({
  page,
}) => {
  await page.goto("/login");
  const sinContorno: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const e = getComputedStyle(el);
      const visible = e.outlineStyle !== "none" && parseFloat(e.outlineWidth) >= 2;
      return {
        etiqueta: `${el.tagName.toLowerCase()} ${(el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 25)}`,
        visible,
      };
    });
    if (info && !info.visible) sinContorno.push(info.etiqueta);
  }
  expect(sinContorno).toEqual([]);
});

test("«Saltar al contenido» y los temas de ayuda se manejan solo con el teclado", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/help");
  await page.waitForSelector("#barra-lateral"); // el panel aparece cuando se lee la sesión
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#contenido")).toBeFocused();
  const tema = page.getByRole("button", { name: /Tokens de gateway/ });
  await tema.focus();
  await page.keyboard.press("Enter");
  await expect(tema).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Space");
  await expect(tema).toHaveAttribute("aria-expanded", "false");
});

test("el menú se contrae y se vuelve a abrir con el teclado y mantiene el foco", async ({
  page,
}) => {
  await conSesion(page, "user");
  await page.goto("/inbox");
  const flecha = page.getByRole("button", { name: "Contraer el menú" });
  await flecha.focus();
  await page.keyboard.press("Enter");
  const abrir = page.getByRole("button", { name: "Abrir el menú" });
  await expect(abrir).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Contraer el menú" })).toBeFocused();
});

test("con «reducir movimiento» no hay transiciones ni animaciones", async ({ browser }) => {
  const contexto = await browser.newContext({ reducedMotion: "reduce" });
  const page = await contexto.newPage();
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "jah-sesion-demo",
      JSON.stringify({ correo: "u@e.com", nombre: "U", rol: "user", permisos: [] }),
    ),
  );
  await page.goto("/inbox");
  await page.waitForSelector("#barra-lateral");
  const duraciones = await page.evaluate(
    () =>
      [...document.querySelectorAll("*")]
        .map((e) => getComputedStyle(e))
        .filter(
          (s) =>
            parseFloat(s.transitionDuration) > 0.001 || parseFloat(s.animationDuration) > 0.001,
        ).length,
  );
  expect(duraciones).toBe(0);
  await contexto.close();
});

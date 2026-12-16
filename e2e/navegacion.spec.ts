// Navegación entre el panel, la portada y las páginas públicas: siempre hay una salida (pedido del titular, 2026-12-04).
import { expect, test } from "@playwright/test";
import { conSesion } from "./ayudas";

test.describe("el logo y la cabecera llevan siempre a alguna parte", () => {
  test("dentro del panel, el logo vuelve a la portada y la portada ofrece «Ir al panel»", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await page.getByRole("link", { name: "Ir a la portada" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Tu agente propone. Tú decides." }),
    ).toBeVisible();
    // Con sesión iniciada, el botón de la cabecera lleva de vuelta al panel.
    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Ir al panel" })
      .click();
    await expect(page).toHaveURL(/\/inbox$/);
  });

  for (const ruta of [
    "/legal/aviso",
    "/legal/privacidad",
    "/legal/cookies",
    "/legal/terminos",
    "/legal/accesibilidad",
    "/legal/denuncias",
    "/contact",
    "/faq",
    "/about",
    "/demo",
  ]) {
    test(`${ruta}: tiene la cabecera completa, el logo vuelve al inicio y se puede ir al acceso`, async ({
      page,
    }) => {
      await page.goto(ruta);
      const nav = page.getByRole("navigation", { name: "Navegación principal" });
      await expect(nav.getByRole("link", { name: "Documentación" })).toBeVisible();
      // Sin sesión, el botón de la cabecera es «Iniciar sesión».
      await expect(nav.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
        "href",
        "/login",
      );
      await page.getByRole("link", { name: "Ir a la portada" }).click();
      await expect(page).toHaveURL(/\/$/);
    });
  }

  test("en una página legal con sesión, la cabecera ofrece ir al panel", async ({ page }) => {
    await conSesion(page);
    await page.goto("/legal/aviso");
    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Ir al panel" })
      .click();
    await expect(page).toHaveURL(/\/inbox$/);
  });

  test("las pantallas de acceso también tienen el logo hacia la portada", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Ir a la portada" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

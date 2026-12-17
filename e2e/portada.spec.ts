// Portada y sitio público (doc 35): la raíz ya no redirige al acceso.
import { expect, test } from "@playwright/test";

test.describe("portada", () => {
  test("la raíz muestra la portada y «Iniciar sesión» lleva al acceso real", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Tu agente propone. Tú decides." }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Iniciar sesión" })
      .click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("el menú lleva a la documentación, a los tutoriales y a la página provisional de la demo", async ({
    page,
  }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await expect(nav.getByRole("link", { name: "Demo" })).toHaveAttribute("href", "/demo");
    await expect(nav.getByText(/Próximamente/)).toHaveCount(0);
    await nav.getByRole("link", { name: "Documentación" }).click();
    await expect(page).toHaveURL(/\/docs$/);
    await page.getByRole("main").getByRole("link", { name: "Qué es JHesclusa" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Qué es JHesclusa" })).toBeVisible();
    await page.goto("/aprender");
    await page.getByRole("main").getByRole("link", { name: "Conectar Claude Code" }).click();
    await expect(page).toHaveURL(/\/aprender\/conectar-claude-code$/);
  });

  test("cambia de idioma y no hace ninguna petición a otros orígenes", async ({ page }) => {
    const externas: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (!["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http"))
        externas.push(r.url());
    });
    await page.goto("/");
    await page.getByRole("radio", { name: "English" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Your agent proposes. You decide." }),
    ).toBeVisible();
    expect(externas).toEqual([]);
  });

  test("el botón flotante de accesibilidad aplica y recuerda las opciones también sin sesión", async ({
    page,
  }) => {
    // 2026-12-17: tamaño, contraste, animaciones y densidad a mano en todo el sitio público.
    await page.goto("/");
    const boton = page.getByRole("button", { name: /Accesibilidad: tamaño del texto/ });
    await boton.click();
    await page.getByRole("radio", { name: "Grande", exact: true }).click();
    await page.getByRole("switch", { name: /Reducir animaciones/ }).check();
    await expect(page.locator("html")).toHaveAttribute("data-text", "large");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    await page.keyboard.press("Escape");
    await expect(boton).toBeFocused();
    // Se mantiene al recargar y en otra página pública (la copia del dispositivo la aplica el arranque).
    await page.goto("/faq");
    await expect(page.locator("html")).toHaveAttribute("data-text", "large");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    await expect(
      page.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }),
    ).toBeVisible();
  });

  test("las rutas de docs y tutoriales desconocidas no rompen la página", async ({ page }) => {
    // Desde la 404 propia (16/12): título, explicación y salidas a las zonas principales.
    for (const ruta of ["/docs/no-existe", "/aprender/no-existe"]) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
      await expect(page.getByText("La dirección no existe o ha cambiado.")).toBeVisible();
    }
  });
});

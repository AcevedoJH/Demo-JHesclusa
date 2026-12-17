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

  test("móvil: el menú se abre pegado a su lado y el interruptor lo pasa todo a la izquierda", async ({
    browser,
  }) => {
    // 2026-12-17 (doc 35): caja flotante junto al ☰, opciones alineadas a su lado e interruptor de lado sincronizado
    // con «Posición del botón» de accesibilidad. Se recuerda al recargar (lo aplica el script de arranque).
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    const caja = (sel: string) => page.locator(sel).first().boundingBox();
    const menu = page.getByRole("button", { name: /Menú/ });
    await menu.click();
    const nav = page.locator("#sitio-nav");
    await expect(nav).toBeVisible();
    await page.waitForTimeout(400); // fin de la animación de apertura
    // A la derecha: la marca pegada a la izquierda, el ☰ a la derecha y la caja del menú pegada a la derecha.
    const marca = (await caja(".sitio-cabecera .sitio-marca"))!;
    const boton = (await caja(".sitio-menu-boton"))!;
    const cajaMenu = (await nav.boundingBox())!;
    expect(marca.x).toBeLessThan(40);
    expect(boton.x + boton.width).toBeGreaterThan(390 - 40);
    expect(cajaMenu.x + cajaMenu.width).toBeGreaterThan(390 - 20);
    expect(cajaMenu.width).toBeLessThan(390 - 40); // ajustada a su contenido, no a todo el ancho
    // Las opciones van alineadas a la derecha de la caja (borde derecho de «Cómo funciona» junto al de la caja).
    const opcion = (await nav.getByRole("link", { name: "Cómo funciona" }).boundingBox())!;
    expect(cajaMenu.x + cajaMenu.width - (opcion.x + opcion.width)).toBeLessThan(24);
    expect(opcion.x - cajaMenu.x).toBeGreaterThan(24);

    await page.getByRole("switch", { name: "Lado del menú: a la derecha" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-menu-lado", "izquierda");
    await page.waitForTimeout(500); // fin del deslizamiento
    expect((await caja(".sitio-cabecera .sitio-marca"))!.x).toBeGreaterThan(390 / 2);
    expect((await caja(".sitio-menu-boton"))!.x).toBeLessThan(40);
    expect((await nav.boundingBox())!.x).toBeLessThan(20);
    expect((await caja(".a11y-boton"))!.x).toBeLessThan(40);

    // Se recuerda al recargar, y el interruptor de accesibilidad lo refleja.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-menu-lado", "izquierda");
    await page.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }).click();
    const delPanel = page.getByRole("switch", { name: "Posición del botón: a la derecha" });
    await expect(delPanel).toHaveAttribute("aria-checked", "false");
    await delPanel.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-menu-lado", "izquierda");
    await contexto.close();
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

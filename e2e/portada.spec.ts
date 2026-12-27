// Home page and public site: the root no longer redirects to sign-in.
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
    await page
      .getByRole("main")
      .getByRole("link", { name: "Conectar tu agente (Claude Code y Codex)" })
      .click();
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
    // Size, contrast, animations and density by hand across the whole public site.
    await page.goto("/");
    const boton = page.getByRole("button", { name: /Accesibilidad: tamaño del texto/ });
    await boton.click();
    await page.getByRole("radio", { name: "Grande", exact: true }).click();
    await page.getByRole("switch", { name: /Reducir animaciones/ }).check();
    await expect(page.locator("html")).toHaveAttribute("data-text", "large");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    await page.keyboard.press("Escape");
    await expect(boton).toBeFocused();
    // It is kept on reload and on another public page (the device's copy is applied at startup).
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
    // Floating box next to the ☰, options aligned beside it and a side switch synchronised
    // with the accessibility "Button position". It is remembered on reload (applied by the startup script).
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    const caja = (sel: string) => page.locator(sel).first().boundingBox();
    const menu = page.getByRole("button", { name: /Menú/ });
    await menu.click();
    const nav = page.locator("#sitio-nav");
    await expect(nav).toBeVisible();
    await page.waitForTimeout(400); // end of the opening animation
    // On the right: the brand stuck to the left, the ☰ to the right and the menu box stuck to the right.
    const marca = (await caja(".sitio-cabecera .sitio-marca"))!;
    const boton = (await caja(".sitio-menu-boton"))!;
    const cajaMenu = (await nav.boundingBox())!;
    expect(marca.x).toBeLessThan(40);
    expect(boton.x + boton.width).toBeGreaterThan(390 - 40);
    expect(cajaMenu.x + cajaMenu.width).toBeGreaterThan(390 - 20);
    expect(cajaMenu.width).toBeLessThan(390 - 40); // fitted to its content, not to the whole width
    // The options are aligned to the right of the box (the right edge of "How it works" next to the box's).
    const opcion = (await nav.getByRole("link", { name: "Cómo funciona" }).boundingBox())!;
    expect(cajaMenu.x + cajaMenu.width - (opcion.x + opcion.width)).toBeLessThan(24);
    expect(opcion.x - cajaMenu.x).toBeGreaterThan(24);

    await page.getByRole("switch", { name: "Lado del menú: a la derecha" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-menu-lado", "izquierda");
    await page.waitForTimeout(500); // end of the slide
    expect((await caja(".sitio-cabecera .sitio-marca"))!.x).toBeGreaterThan(390 / 2);
    expect((await caja(".sitio-menu-boton"))!.x).toBeLessThan(40);
    expect((await nav.boundingBox())!.x).toBeLessThan(20);
    expect((await caja(".a11y-boton"))!.x).toBeLessThan(40);

    // It is remembered on reload, and the accessibility switch reflects it.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-menu-lado", "izquierda");
    await page.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }).click();
    const delPanel = page.getByRole("switch", { name: "Posición del botón: a la derecha" });
    await expect(delPanel).toHaveAttribute("aria-checked", "false");
    await delPanel.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-menu-lado", "izquierda");
    await contexto.close();
  });

  test("móvil: la barra del navegador que sale y se esconde (cambia solo el alto) no mueve las pistas ni salta la página", async ({
    browser,
  }) => {
    // On a real phone, scrolling raises/lowers the address bar and `innerHeight` changes by a few
    // tens of pixels. Before, that re-measured the tracks and, scrolling up from the end, the page jumped to the middle of
    // the roadmap. Now a height-only change (< 25 %) is ignored.
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    await expect(page.locator("#hoja-de-ruta")).toHaveClass(/hoja-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    // Go to the end of the page (the footer) and note the tracks' height and where we are.
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    await page.waitForTimeout(300);
    const antes = await page.evaluate(() => ({
      pista: document.querySelector<HTMLElement>(".hoja-pista")!.style.height,
      pila: document.querySelector<HTMLElement>(".pila-pista")!.style.height,
      y: window.scrollY,
      fin: document.documentElement.scrollHeight,
    }));
    // The browser bar appears: the height drops 70 px. It hides again: it rises.
    for (const alto of [730, 800, 730]) {
      await page.setViewportSize({ width: 390, height: alto });
      await page.waitForTimeout(250);
    }
    const despues = await page.evaluate(() => ({
      pista: document.querySelector<HTMLElement>(".hoja-pista")!.style.height,
      pila: document.querySelector<HTMLElement>(".pila-pista")!.style.height,
      fin: document.documentElement.scrollHeight,
    }));
    expect(despues.pista).toBe(antes.pista);
    expect(despues.pila).toBe(antes.pila);
    expect(despues.fin).toBe(antes.fin); // the page does not change length
    await contexto.close();
  });

  test("móvil: las animaciones no se deshacen al subir: se congelan, y al subir más se reinician", async ({
    browser,
  }) => {
    // For performance and clarity, scrolling up does NOT unwrap the roadmap nor the stack. A little upward
    // leaves the scene as it was; scrolling up more resets it (scroll returns to the start of the track, with the scene
    // pinned, so no jump of place is seen) and on scrolling down again the animation starts from scratch.
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    await expect(page.locator("#hoja-de-ruta")).toHaveClass(/hoja-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const pantallas = async (n: number) => {
      await page.evaluate((n) => {
        const pista = document.querySelector<HTMLElement>(".hoja-pista")!;
        const arriba = parseFloat(pista.style.getPropertyValue("--hoja-top"));
        const top = pista.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top - arriba + n * window.innerHeight, behavior: "instant" });
      }, n);
      await page.waitForTimeout(200);
    };
    const abiertos = () =>
      page.evaluate(
        () =>
          [
            ...document.querySelectorAll<HTMLElement>(
              ".hoja-fijada .sitio-linea > .fase:first-child li",
            ),
          ].filter((li) => Number(li.style.opacity) === 1).length,
      );
    // Scroll down in steps (like a finger) until the first card has all its points.
    for (const n of [0.1, 0.3, 0.5, 0.7, 0.9]) await pantallas(n);
    const lleno = await abiertos();
    expect(lleno).toBeGreaterThan(0);
    // Scroll up a little (40 px): nothing is unwrapped.
    await page.evaluate(() => window.scrollBy({ top: -40, behavior: "instant" }));
    await page.waitForTimeout(200);
    expect(await abiertos()).toBe(lleno);
    // Scroll up more (in steps): the scene resets (no point open) and the scroll stays at the start of the track.
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => window.scrollBy({ top: -60, behavior: "instant" }));
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(200);
    expect(await abiertos()).toBe(0);
    // And on scrolling down again, the animation plays again.
    for (const n of [0.3, 0.6, 0.9]) await pantallas(n);
    expect(await abiertos()).toBeGreaterThan(0);
    await contexto.close();
  });

  test("móvil: «Hoja de ruta» se queda fija y las tarjetas avanzan con el scroll, y se suelta al final", async ({
    browser,
  }) => {
    // The section pins under the header, all cards are chained to the line, the
    // current one opens its points, and on reaching the last one the page continues.
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    const sec = page.locator("#hoja-de-ruta");
    await expect(sec).toHaveClass(/hoja-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600); // fonts and images finish settling and the hook measures again
    // The track's run is measured and each point is jumped to without animation (the site scrolls smoothly).
    const geom = await page.evaluate(() => {
      const pista = document.querySelector<HTMLElement>(".hoja-pista")!;
      return {
        top: pista.getBoundingClientRect().top + window.scrollY,
        alto: pista.getBoundingClientRect().height,
        // Where the scene pins: the same figure the hook uses (the header's rounded height).
        arriba: parseFloat(pista.style.getPropertyValue("--hoja-top")),
        vh: window.innerHeight,
      };
    });
    // The track's position is read at the moment of each jump: on load, images and fonts shift the
    // rest of the page a few pixels and an old measurement would deviate the scroll.
    const irA = async (pantallas: number) => {
      await page.evaluate(
        ({ pantallas, arriba }) => {
          const pista = document.querySelector<HTMLElement>(".hoja-pista")!;
          const top = pista.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({
            top: top - arriba + pantallas * window.innerHeight,
            behavior: "instant",
          });
        },
        { pantallas, arriba: geom.arriba },
      );
      await page.waitForTimeout(300);
    };
    const estado = () =>
      page.evaluate(() => {
        const fases = [
          ...document.querySelectorAll<HTMLElement>(".hoja-fijada .sitio-linea > .fase"),
        ];
        const escena = document.querySelector<HTMLElement>(".hoja-escena")!.getBoundingClientRect();
        const puntos0 = [...fases[0].querySelectorAll<HTMLElement>("li")].map((li) =>
          Number(li.style.opacity),
        );
        return {
          escenaTop: Math.round(escena.top),
          visibles: fases.filter((f) => f.style.visibility === "visible").length,
          puntos0,
          opacidades: fases.map((f) => Number(f.style.opacity)),
          soga: parseFloat(document.querySelector<HTMLElement>(".hoja-soga")!.style.height),
        };
      });

    // On arrival: ALL the cards are chained (several are seen), the first one with no points yet.
    await irA(0);
    const inicio = await estado();
    expect(inicio.visibles).toBeGreaterThanOrEqual(3);
    // "Not opened yet" with some slack: one pixel of difference when measuring the page must not break the test.
    expect(inicio.puntos0.every((o) => o < 0.05)).toBe(true);
    expect(inicio.soga).toBeGreaterThan(300);

    // Pinned: between two scrolls inside the track the scene does not move and the first card opens its points.
    await irA(0.3);
    const medio = await estado();
    await irA(0.55);
    const casi = await estado();
    expect(Math.abs(medio.escenaTop - casi.escenaTop)).toBeLessThanOrEqual(1);
    expect(medio.puntos0.some((o) => o > 0)).toBe(true);
    expect(casi.puntos0.filter((o) => o === 1).length).toBeGreaterThan(
      medio.puntos0.filter((o) => o === 1).length - 1,
    );

    // Pause with the card complete: two consecutive scrolls in the final wait change nothing.
    await irA(0.9);
    const a = await estado();
    await irA(0.95);
    const b = await estado();
    expect(a.puntos0.every((o) => o === 1)).toBe(true);
    expect(b.opacidades[0]).toBe(a.opacidades[0]);

    // At the end of the track it is released: the scene rises with the page and the line ends at the last card.
    await page.evaluate((vh) => {
      const pista = document.querySelector<HTMLElement>(".hoja-pista")!;
      const r = pista.getBoundingClientRect();
      window.scrollTo({ top: r.top + window.scrollY + r.height - vh * 0.2, behavior: "instant" });
    }, geom.vh);
    await page.waitForTimeout(300);
    expect((await estado()).escenaTop).toBeLessThan(geom.arriba - 5);

    // Backwards, back to the start, everything returns to its place.
    await irA(0);
    const vuelta = await estado();
    expect(vuelta.puntos0.every((o) => o === 0)).toBe(true);
    expect(vuelta.visibles).toBe(inicio.visibles);
    await contexto.close();
  });

  test("móvil: «Qué incluye» forma una pila de tarjetas torcidas, centrada, con la onda a la vista", async ({
    browser,
  }) => {
    // The cards arrive one by one and settle on top of each other with alternating tilts.
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    const sec = page.locator("section.sitio-pila");
    await expect(sec).toHaveClass(/pila-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const geom = await page.evaluate(() => {
      const pista = document.querySelector<HTMLElement>(".pila-pista")!;
      const cab = document.querySelector<HTMLElement>(".sitio-cabecera")!;
      const top = parseFloat(pista.style.getPropertyValue("--pila-top"));
      return {
        top: pista.getBoundingClientRect().top + window.scrollY,
        alto: pista.getBoundingClientRect().height,
        pin: top,
        arriba: cab.getBoundingClientRect().bottom,
        vh: window.innerHeight,
      };
    });
    const irA = async (pantallas: number) => {
      await page.evaluate((pantallas) => {
        const pista = document.querySelector<HTMLElement>(".pila-pista")!;
        const pin = parseFloat(pista.style.getPropertyValue("--pila-top"));
        const top = pista.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top - pin + pantallas * window.innerHeight, behavior: "instant" });
      }, pantallas);
      await page.waitForTimeout(300);
    };
    const medir = () =>
      page.evaluate(() => {
        const lis = [...document.querySelectorAll<HTMLElement>(".pila-fijada .sitio-rejilla > li")];
        const cajas = lis.map((li) => li.getBoundingClientRect());
        const onda = document
          .querySelector<HTMLElement>(".pila-escena .portada-onda")!
          .getBoundingClientRect();
        const giro = (li: HTMLElement) => {
          const m = new DOMMatrixReadOnly(getComputedStyle(li).transform);
          return Math.atan2(m.b, m.a) * (180 / Math.PI);
        };
        return {
          giros: lis.map(giro),
          visibles: lis.filter((li) => li.style.visibility === "visible").length,
          arriba: Math.min(...cajas.map((c) => c.top)),
          abajo: Math.max(...cajas.map((c) => c.bottom)),
          ondaTop: onda.top,
          ondaBottom: onda.bottom,
        };
      });

    // On arrival only the first card is seen; the others wait off-screen.
    await irA(0);
    expect((await medir()).visibles).toBe(1);
    // Halfway through, with the wave always in view (it pins with the section).
    for (const pantallas of [0.4, 1.3, 2.4, 3.5]) {
      await irA(pantallas);
      const m = await medir();
      expect(m.ondaTop).toBeGreaterThan(geom.arriba - 1);
      expect(m.ondaBottom).toBeLessThan(geom.vh);
    }
    // At the end they are all settled, with alternating angles from 1.8° to 3.8°, and the stack is centred on screen.
    await irA(4.5); // the stack's total run is 4.55 screens
    const fin = await medir();
    expect(fin.visibles).toBe(6);
    fin.giros.forEach((g, i) => {
      expect(Math.abs(g)).toBeGreaterThan(1.5);
      expect(Math.abs(g)).toBeLessThan(4.1);
      if (i > 0) expect(Math.sign(g)).not.toBe(Math.sign(fin.giros[i - 1]));
    });
    const centro = (fin.arriba + fin.abajo) / 2;
    expect(Math.abs(centro - (geom.arriba + geom.vh) / 2)).toBeLessThan(45);
    // On release the page continues: the scene leaves through the top.
    await page.evaluate((vh) => {
      const pista = document.querySelector<HTMLElement>(".pila-pista")!;
      const r = pista.getBoundingClientRect();
      window.scrollTo({ top: r.top + window.scrollY + r.height - vh * 0.1, behavior: "instant" });
    }, geom.vh);
    await page.waitForTimeout(300);
    expect((await medir()).abajo).toBeLessThan(geom.vh);
    await contexto.close();
  });

  test("móvil: pulsar «Más información» en la pila y volver atrás deja la animación en el mismo punto", async ({
    browser,
  }) => {
    // Key user experience. Whoever stops at a "What it includes" card, enters its tutorial and
    // returns with "back" must find that SAME card at the front (not the start, nor the home above).
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    await expect(page.locator("section.sitio-pila")).toHaveClass(/pila-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const alFrente = () =>
      page.evaluate(() => {
        const visibles = [
          ...document.querySelectorAll<HTMLElement>(".pila-fijada .sitio-rejilla > li"),
        ].filter((li) => li.style.visibility === "visible");
        const frente = visibles[visibles.length - 1];
        return {
          titulo: frente.querySelector("h3")!.textContent,
          scroll: Math.round(window.scrollY),
        };
      });
    // Reach the third card (run: 0.3 of wait + 0.85 per card, and a little more).
    await page.evaluate(() => {
      const pista = document.querySelector<HTMLElement>(".pila-pista")!;
      const pin = parseFloat(pista.style.getPropertyValue("--pila-top"));
      const top = pista.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top - pin + (0.3 + 0.85 * 2 + 0.4) * window.innerHeight,
        behavior: "instant",
      });
    });
    await page.waitForTimeout(400);
    const antes = await alFrente();
    expect(antes.scroll).toBeGreaterThan(1000);
    // Click the "More information" of the card at the front, with the mouse at its real position.
    const enlace = page
      .locator(".pila-fijada .sitio-rejilla > li")
      .filter({ hasText: antes.titulo! })
      .getByRole("link", { name: "Más información" });
    await enlace.click();
    await expect(page).toHaveURL(/\/aprender\//);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await page.waitForTimeout(1500);
    const despues = await alFrente();
    expect(despues.titulo).toBe(antes.titulo);
    expect(Math.abs(despues.scroll - antes.scroll)).toBeLessThan(5);
    await contexto.close();
  });

  test("escritorio y «menos movimiento»: los efectos de móvil no se montan y todo queda a la vista", async ({
    browser,
  }) => {
    for (const opciones of [
      { viewport: { width: 1280, height: 800 } },
      { viewport: { width: 390, height: 800 }, reducedMotion: "reduce" as const },
    ]) {
      const contexto = await browser.newContext(opciones);
      const page = await contexto.newPage();
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Qué incluye" })).toBeAttached();
      await expect(page.locator(".pila-fijada, .hoja-fijada")).toHaveCount(0);
      // The cards stay in the normal grid (in flow, not stacked on top of each other).
      const posiciones = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".sitio-rejilla > li")].map(
          (li) => getComputedStyle(li).position,
        ),
      );
      expect(posiciones.every((p) => p !== "absolute")).toBe(true);
      await contexto.close();
    }
  });

  test("las rutas de docs y tutoriales desconocidas no rompen la página", async ({ page }) => {
    // From our own 404: title, explanation and exits to the main areas.
    for (const ruta of ["/docs/no-existe", "/aprender/no-existe"]) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
      await expect(page.getByText("La dirección no existe o ha cambiado.")).toBeVisible();
    }
  });
});

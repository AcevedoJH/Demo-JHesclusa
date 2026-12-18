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

  test("móvil: la barra del navegador que sale y se esconde (cambia solo el alto) no mueve las pistas ni salta la página", async ({
    browser,
  }) => {
    // 2026-12-18: en un móvil real, al hacer scroll sube/baja la barra de direcciones y `innerHeight` cambia unas
    // decenas de píxeles. Antes eso volvía a medir las pistas y, al subir desde el final, la página saltaba a mitad de
    // la hoja de ruta. Ahora un cambio solo de alto (< 25 %) se ignora.
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    await expect(page.locator("#hoja-de-ruta")).toHaveClass(/hoja-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    // Se va al final de la página (el pie) y se anota el alto de las pistas y dónde se está.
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
    // Sale la barra del navegador: el alto baja 70 px. Se esconde otra vez: sube.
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
    expect(despues.fin).toBe(antes.fin); // la página no cambia de largo
    await contexto.close();
  });

  test("móvil: las animaciones no se deshacen al subir: se congelan, y al subir más se reinician", async ({
    browser,
  }) => {
    // 2026-12-18: por rendimiento y claridad, subir NO desenvuelve la hoja de ruta ni la pila. Un poco hacia arriba
    // deja la escena como estaba; subir más la reinicia (el scroll vuelve al principio de la pista, con la escena
    // fijada, así que no se ve ningún salto de sitio) y al volver a bajar la animación empieza de cero.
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
    // Se baja por pasos (como un dedo) hasta que la primera tarjeta tiene todos sus puntos.
    for (const n of [0.1, 0.3, 0.5, 0.7, 0.9]) await pantallas(n);
    const lleno = await abiertos();
    expect(lleno).toBeGreaterThan(0);
    // Subir un poco (40 px): no desenvuelve nada.
    await page.evaluate(() => window.scrollBy({ top: -40, behavior: "instant" }));
    await page.waitForTimeout(200);
    expect(await abiertos()).toBe(lleno);
    // Subir más (por pasos): la escena se reinicia (ningún punto abierto) y el scroll queda al principio de la pista.
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => window.scrollBy({ top: -60, behavior: "instant" }));
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(200);
    expect(await abiertos()).toBe(0);
    // Y al volver a bajar, la animación se reproduce otra vez.
    for (const n of [0.3, 0.6, 0.9]) await pantallas(n);
    expect(await abiertos()).toBeGreaterThan(0);
    await contexto.close();
  });

  test("móvil: «Hoja de ruta» se queda fija y las tarjetas avanzan con el scroll, y se suelta al final", async ({
    browser,
  }) => {
    // 2026-12-17 (doc 35): la sección se fija bajo la cabecera, están todas las tarjetas encadenadas a la línea, la
    // actual va abriendo sus puntos, y al llegar la última la página sigue.
    const contexto = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await contexto.newPage();
    await page.goto("/");
    const sec = page.locator("#hoja-de-ruta");
    await expect(sec).toHaveClass(/hoja-fijada/);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600); // fuentes e imágenes terminan de colocarse y el hook vuelve a medir
    // Se mide el recorrido de la pista y se salta a cada punto sin animación (el sitio hace scroll suave).
    const geom = await page.evaluate(() => {
      const pista = document.querySelector<HTMLElement>(".hoja-pista")!;
      return {
        top: pista.getBoundingClientRect().top + window.scrollY,
        alto: pista.getBoundingClientRect().height,
        // Donde se fija la escena: la misma cifra que usa el hook (el alto redondeado de la cabecera).
        arriba: parseFloat(pista.style.getPropertyValue("--hoja-top")),
        vh: window.innerHeight,
      };
    });
    // La posición de la pista se lee en el momento de cada salto: al cargar, las imágenes y las fuentes mueven el
    // resto de la página unos píxeles y una medida vieja desviaría el scroll.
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

    // Al llegar: están TODAS las tarjetas encadenadas (se ven varias), la primera sin puntos todavía.
    await irA(0);
    const inicio = await estado();
    expect(inicio.visibles).toBeGreaterThanOrEqual(3);
    expect(inicio.puntos0.every((o) => o === 0)).toBe(true);
    expect(inicio.soga).toBeGreaterThan(300);

    // Fija: entre dos scrolls dentro de la pista la escena no se mueve y la primera tarjeta va abriendo sus puntos.
    await irA(0.3);
    const medio = await estado();
    await irA(0.55);
    const casi = await estado();
    expect(Math.abs(medio.escenaTop - casi.escenaTop)).toBeLessThanOrEqual(1);
    expect(medio.puntos0.some((o) => o > 0)).toBe(true);
    expect(casi.puntos0.filter((o) => o === 1).length).toBeGreaterThan(
      medio.puntos0.filter((o) => o === 1).length - 1,
    );

    // Pausa con la tarjeta completa: dos scrolls seguidos en la espera final no cambian nada.
    await irA(0.9);
    const a = await estado();
    await irA(0.95);
    const b = await estado();
    expect(a.puntos0.every((o) => o === 1)).toBe(true);
    expect(b.opacidades[0]).toBe(a.opacidades[0]);

    // Al final de la pista se suelta: la escena sube con la página y la línea acaba en la última tarjeta.
    await page.evaluate((vh) => {
      const pista = document.querySelector<HTMLElement>(".hoja-pista")!;
      const r = pista.getBoundingClientRect();
      window.scrollTo({ top: r.top + window.scrollY + r.height - vh * 0.2, behavior: "instant" });
    }, geom.vh);
    await page.waitForTimeout(300);
    expect((await estado()).escenaTop).toBeLessThan(geom.arriba - 5);

    // Hacia atrás, de vuelta al principio, todo vuelve a su sitio.
    await irA(0);
    const vuelta = await estado();
    expect(vuelta.puntos0.every((o) => o === 0)).toBe(true);
    expect(vuelta.visibles).toBe(inicio.visibles);
    await contexto.close();
  });

  test("móvil: «Qué incluye» forma una pila de tarjetas torcidas, centrada, con la onda a la vista", async ({
    browser,
  }) => {
    // 2026-12-17 (doc 35): las tarjetas llegan una a una y se posan unas sobre otras con giros alternos.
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

    // Al llegar solo se ve la primera tarjeta; las demás esperan fuera de la pantalla.
    await irA(0);
    expect((await medir()).visibles).toBe(1);
    // A mitad de recorrido, con la onda siempre a la vista (se fija con la sección).
    for (const pantallas of [0.4, 1.3, 2.4, 3.5]) {
      await irA(pantallas);
      const m = await medir();
      expect(m.ondaTop).toBeGreaterThan(geom.arriba - 1);
      expect(m.ondaBottom).toBeLessThan(geom.vh);
    }
    // Al final están todas posadas, con ángulos alternos de 1,8° a 3,8°, y la pila queda centrada en pantalla.
    await irA(4.5); // el recorrido total de la pila es de 4,55 pantallas
    const fin = await medir();
    expect(fin.visibles).toBe(6);
    fin.giros.forEach((g, i) => {
      expect(Math.abs(g)).toBeGreaterThan(1.5);
      expect(Math.abs(g)).toBeLessThan(4.1);
      if (i > 0) expect(Math.sign(g)).not.toBe(Math.sign(fin.giros[i - 1]));
    });
    const centro = (fin.arriba + fin.abajo) / 2;
    expect(Math.abs(centro - (geom.arriba + geom.vh) / 2)).toBeLessThan(45);
    // Al soltarse sigue la página: la escena sale por arriba.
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
    // 2026-12-17: experiencia de usuario clave. Quien se para en una tarjeta de «Qué incluye», entra en su tutorial y
    // vuelve con «atrás» tiene que reencontrar esa MISMA tarjeta al frente (no el principio, ni la portada de arriba).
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
    // Se llega a la tercera tarjeta (recorrido: 0,3 de espera + 0,85 por tarjeta, y un poco más).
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
    // Se pulsa el «Más información» de la tarjeta que está al frente, con el ratón en su sitio real.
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
      // Las tarjetas siguen en la rejilla normal (en flujo, no apiladas una sobre otra).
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
    // Desde la 404 propia (16/12): título, explicación y salidas a las zonas principales.
    for (const ruta of ["/docs/no-existe", "/aprender/no-existe"]) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
      await expect(page.getByText("La dirección no existe o ha cambiado.")).toBeVisible();
    }
  });
});

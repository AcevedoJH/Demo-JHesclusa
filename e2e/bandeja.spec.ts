// Pruebas de extremo a extremo del panel y la bandeja de aprobación (FE-3).
import { expect, test } from "@playwright/test";
import { conSesion } from "./ayudas";

test.describe("acceso al panel", () => {
  test("sin sesión, el panel lleva al acceso", async ({ page }) => {
    await page.goto("/inbox");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("iniciar sesión lleva a la bandeja; cerrar sesión vuelve al acceso y el panel queda protegido", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico", { exact: true }).fill("titular@ejemplo.com");
    await page.getByLabel("Contraseña", { exact: true }).fill("lo-que-sea");
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(page.getByRole("heading", { level: 1, name: "Redes sociales" })).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/inbox");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("credenciales vacías o inválidas muestran un error neutro", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico", { exact: true }).fill("no-es-un-correo");
    await page.getByLabel("Contraseña", { exact: true }).fill("x");
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
    await expect(page.locator(".alert.err")).toContainText("Correo o contraseña incorrectos");
  });
});

test.describe("bandeja", () => {
  test.beforeEach(async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toBeVisible();
  });

  test("muestra contadores, 3 pendientes y el detalle de la primera", async ({ page }) => {
    await expect(page.locator(".list .item")).toHaveCount(3);
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toHaveText("Pendientes (3)");
    await expect(page.getByRole("group", { name: "Vista previa" })).toBeVisible();
  });

  test("el detalle muestra lo que el servidor midió del archivo (MCP-10)", async ({ page }) => {
    await expect(page.getByTestId("media-check")).toContainText("Comprobado por el servidor");
    await expect(page.getByTestId("media-check")).toContainText("1080×1350 px · 1.2 MB");
  });

  test("editar y guardar sube la versión; aprobar la manda a «En cola»", async ({ page }) => {
    const texto = page.getByLabel("Texto de la publicación", { exact: true });
    await texto.fill("Texto corregido por la persona");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados (v2)")).toBeVisible();
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await expect(page.getByText(/Aprobada: pasa a la cola/)).toBeVisible();
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toHaveText("Pendientes (2)");
    await page.getByRole("tab", { name: "En cola" }).click();
    await expect(
      page.getByRole("button", { name: /Texto corregido por la persona/ }),
    ).toBeVisible();
  });

  test("vuelta atrás: una publicación aprobada vuelve a pendiente, se corrige y se aprueba de nuevo", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await expect(page.getByText(/Aprobada: pasa a la cola/)).toBeVisible();
    await page.getByRole("tab", { name: "En cola" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await page.getByRole("button", { name: "Volver a pendiente de aprobación" }).click();
    await expect(page.getByText("Vuelve a estar pendiente de aprobación")).toBeVisible();
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toHaveText("Pendientes (3)");
    await page
      .getByLabel("Texto de la publicación", { exact: true })
      .fill("Texto corregido tras deshacer");
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await expect(page.getByText(/Aprobada: pasa a la cola/)).toBeVisible();
  });

  test("«Publicar ya» desde la cola: pide confirmación y la publicación sale sin esperar", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await expect(page.getByText(/Aprobada: pasa a la cola/)).toBeVisible();
    await page.getByRole("tab", { name: "En cola" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await page.getByRole("button", { name: "Publicar ya", exact: true }).click();
    const dialogo = page.getByRole("dialog", { name: "Publicar ahora" });
    await dialogo.getByRole("button", { name: "Publicar ya", exact: true }).click();
    await expect(page.getByText(/Aprobada: se publicará en el próximo ciclo/)).toBeVisible();
  });

  test("papelera: enviar, restaurar y eliminar para siempre; hay pestaña de publicadas", async ({
    page,
  }) => {
    await page.getByRole("tab", { name: "Publicadas" }).click();
    await expect(page.getByRole("button", { name: /Mitos sobre el dolor lumbar/ })).toBeVisible();
    await page.getByRole("tab", { name: "Pendientes" }).click();
    // Enviar a la papelera (con confirmación).
    await page.getByRole("button", { name: "Enviar a la papelera" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Enviar a la papelera" }).click();
    await expect(page.getByText("Enviada a la papelera")).toBeVisible();
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toHaveText("Pendientes (2)");
    // Aparece en la Papelera; restaurar la devuelve a Pendientes.
    await page.getByRole("tab", { name: "Papelera (1)" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await page.getByRole("button", { name: "Restaurar" }).click();
    await expect(page.getByText("Publicación restaurada")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Pendientes" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toHaveText("Pendientes (3)");
    // Enviar otra vez y eliminarla para siempre (confirmación aparte).
    await page.getByRole("button", { name: "Enviar a la papelera" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Enviar a la papelera" }).click();
    await page.getByRole("tab", { name: "Papelera (1)" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await page.getByRole("button", { name: "Eliminar definitivamente" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Eliminar definitivamente" })
      .click();
    await expect(page.getByText("Publicación eliminada para siempre")).toBeVisible();
    await expect(page.getByText("La papelera está vacía.")).toBeVisible();
  });

  test("rechazar pide un motivo y lo guarda", async ({ page }) => {
    await page.getByRole("button", { name: "Rechazar", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "Rechazar publicación" });
    await modal.getByRole("button", { name: "Rechazar" }).click();
    await expect(page.getByText("El motivo es obligatorio")).toBeVisible();
    await modal.getByLabel(/Motivo/).fill("Falta el logotipo");
    await modal.getByRole("button", { name: "Rechazar" }).click();
    await expect(page.getByText(/Rechazada\. El agente verá el motivo/)).toBeVisible();
    await page.getByRole("tab", { name: "Todas" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await expect(page.getByText(/Falta el logotipo/)).toBeVisible();
  });

  test("reprogramar una rechazada en un paso la deja en la cola con fecha nueva; las fallidas tienen su pestaña", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Rechazar", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "Rechazar publicación" });
    await modal.getByLabel(/Motivo/).fill("Caducada");
    await modal.getByRole("button", { name: "Rechazar" }).click();
    await expect(page.getByText(/Rechazada\. El agente verá el motivo/)).toBeVisible();
    await page.getByRole("tab", { name: "Rechazadas" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await expect(page.getByLabel("Nueva fecha de publicación")).toBeVisible();
    await page.getByRole("button", { name: "Reprogramar y poner en cola" }).click();
    await expect(page.getByText("Reprogramada y aprobada: pasa a la cola")).toBeVisible();
    await page.getByRole("tab", { name: /^En cola/ }).click();
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toBeVisible();
    // Las fallidas no se mezclan con las rechazadas.
    await page.getByRole("tab", { name: /^Fallidas/ }).click();
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toHaveCount(0);
  });

  test("rechazadas: pestaña propia, etiqueta en «Todas» y «Volver a pendiente» la devuelve a revisión", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Rechazar", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "Rechazar publicación" });
    await modal.getByLabel(/Motivo/).fill("Me equivoqué");
    await modal.getByRole("button", { name: "Rechazar" }).click();
    await expect(page.getByText(/Rechazada\. El agente verá el motivo/)).toBeVisible();

    await page.getByRole("tab", { name: "Rechazadas" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await expect(page.getByText("Me equivoqué")).toBeVisible();
    await page.getByRole("tab", { name: "Todas" }).click();
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toContainText("Rechazada");

    await page.getByRole("tab", { name: "Rechazadas" }).click();
    await page.getByRole("button", { name: /3 ejercicios/ }).click();
    await page.getByRole("button", { name: "Volver a pendiente", exact: true }).click();
    await expect(page.getByText(/se ha quitado el rechazo/)).toBeVisible();
    await expect(page.getByRole("tab", { name: "Pendientes" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByLabel("Texto de la publicación", { exact: true })).toBeEnabled();
  });

  test("el modal de rechazo atrapa el foco y se cierra con Escape devolviendo el foco", async ({
    page,
  }) => {
    const abrir = page.getByRole("button", { name: "Rechazar", exact: true });
    await abrir.click();
    const modal = page.getByRole("dialog", { name: "Rechazar publicación" });
    await expect(modal).toBeVisible();
    for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
    expect(await modal.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    await expect(abrir).toBeFocused();
  });

  test("conflicto: si otra persona cambia la publicación se avisa sin borrar lo escrito (tiempo real)", async ({
    page,
  }) => {
    await page
      .getByLabel("Texto de la publicación", { exact: true })
      .pressSequentially(" (mi cambio)");
    await page.getByRole("button", { name: "Simular un cambio de otra persona" }).click();
    await expect(page.getByText(/mientras la editabas/)).toBeVisible();
    await expect(page.getByLabel("Texto de la publicación", { exact: true })).toHaveValue(
      /\(mi cambio\)/,
    );
    // Al guardar, el servidor detecta el conflicto y se recarga la última versión.
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText(/Se ha cargado la última versión/)).toBeVisible();
    await expect(page.getByLabel("Texto de la publicación", { exact: true })).toHaveValue(
      /otra persona/,
    );
  });

  test("una propuesta nueva del agente aparece sola", async ({ page }) => {
    await page.getByRole("button", { name: "Simular una propuesta nueva del agente" }).click();
    await expect(page.getByRole("button", { name: /Propuesta nueva del agente/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /^Pendientes/ })).toHaveText("Pendientes (4)");
  });
});

test.describe("estructura del panel", () => {
  test("el menú lleva al historial y marca la pantalla activa", async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await page.getByRole("link", { name: "Historial" }).click();
    await expect(page).toHaveURL(/\/history$/);
    await expect(page.getByRole("heading", { level: 1, name: "Historial" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Historial" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.locator("tbody tr")).toHaveCount(7);
    await expect(page.getByText("formato no admitido")).toBeVisible();
  });

  test("un usuario sin permisos de administración no ve ni entra en la administración", async ({
    page,
  }) => {
    await conSesion(page, "user");
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: "Invitaciones" })).toHaveCount(0);
    await page.goto("/admin/moderation");
    await expect(page).toHaveURL(/\/inbox$/);
  });

  test("el administrador ve la sección de administración", async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: "Invitaciones" })).toBeVisible();
    await page.getByRole("link", { name: "Moderación" }).click();
    await expect(page).toHaveURL(/\/admin\/moderation$/);
  });

  test("«Saltar al contenido» es lo primero que recibe el foco y lleva al contenido", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toBeVisible();
    await page.keyboard.press("Tab");
    const enlace = page.getByRole("link", { name: "Saltar al contenido" });
    await expect(enlace).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#contenido")).toBeFocused();
  });

  test("el menú tiene una sección por categoría con servidores conectados y la bandeja lleva el selector de servidor (BE-8)", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/inbox");
    const menu = page.getByRole("navigation", { name: "Navegación" });
    // «Bandeja» se llama «Redes sociales»; el servidor externo de ejemplo es de la categoría «Otros».
    await expect(menu.getByRole("link", { name: /Redes sociales/ })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Otros" })).toBeVisible();
    // Con un solo servidor de la categoría, su nombre sale como título fijo (sin desplegable).
    await expect(page.getByTestId("servidor-unico")).toHaveText("Instagram RecuperaFit");
    await expect(page.getByRole("combobox", { name: "Servidor" })).toHaveCount(0);
  });

  test("el idioma elegido se mantiene en el panel", async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await page.getByRole("radio", { name: "English" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Social media" })).toBeVisible();
    await page.getByRole("link", { name: "History" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "History" })).toBeVisible();
  });
});

test.describe("panel en el móvil", () => {
  test.use({ viewport: { width: 420, height: 800 } });

  test("el menú se abre con el botón, indica su estado y se cierra con Escape o al navegar", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/inbox");
    // El botón del topbar cambia de nombre al abrirse («Cerrar menú»): se localiza por lo que controla.
    const boton = page.locator('button[aria-controls="barra-lateral"].menu-btn');
    await expect(boton).toHaveAccessibleName("Abrir menú");
    await expect(boton).toHaveAttribute("aria-expanded", "false");
    await boton.click();
    await expect(boton).toHaveAttribute("aria-expanded", "true");
    await expect(boton).toHaveAccessibleName("Cerrar menú");
    await expect(page.locator("#barra-lateral")).toHaveClass(/open/);
    // Pulsar fuera del cajón (el velo) lo cierra.
    await page.locator(".menu-velo").click({ position: { x: 380, y: 400 } });
    await expect(boton).toHaveAttribute("aria-expanded", "false");
    await boton.click();
    await page.keyboard.press("Escape");
    await expect(boton).toHaveAttribute("aria-expanded", "false");
    await boton.click();
    // La X de la esquina del cajón también lo cierra.
    await page.locator(".cerrar-cajon-btn").click();
    await expect(boton).toHaveAttribute("aria-expanded", "false");
    await boton.click();
    await page.getByRole("link", { name: "Historial" }).click();
    await expect(page).toHaveURL(/\/history$/);
    await expect(boton).toHaveAttribute("aria-expanded", "false");
  });
});

test.describe("bandeja en escritorio: orden y selector", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("el selector móvil no se ve; el orden se cambia y se recuerda; las pestañas llevan su recuento", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toBeVisible();
    await expect(page.locator(".picker")).toBeHidden();
    await expect(page.locator(".grid-stats")).toHaveCount(0); // ya no hay tarjetas de recuento (ni en escritorio)
    await expect(page.getByRole("tab", { name: "Pendientes (3)" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Todas (7)" })).toBeVisible();
    // Se ve el orden, pero no el estado (las pestañas ya lo hacen).
    await expect(page.locator(".sheet-state")).toBeHidden();
    const titulos = () =>
      page.locator(".list .item .t").evaluateAll((l) => l.map((e) => e.textContent?.slice(0, 12)));
    expect(await titulos()).toEqual(["3 ejercicios", "Rutina de 5 ", "Descanso act"]);
    await page.getByRole("button", { name: /Ordenar por/ }).click();
    await page.getByRole("option", { name: "Fecha de publicación: más lejana primero" }).click();
    expect(await titulos()).toEqual(["Descanso act", "Rutina de 5 ", "3 ejercicios"]);
    // El orden se guarda en la cuenta (Preferencias → Bandeja). En la demo la cuenta vive en memoria, así que se
    // comprueba saliendo y volviendo por el menú (recargar devolvería los datos de ejemplo iniciales).
    await page.getByRole("link", { name: "Historial" }).click();
    await page.getByRole("link", { name: /Redes sociales/ }).click();
    await expect(page.locator(".list .item").first()).toContainText("Descanso activo");
  });
});

test.describe("bandeja en el móvil", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test.beforeEach(async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.locator(".picker-main")).toBeVisible();
  });

  test("las tarjetas de recuento no estorban y la lista queda en una hoja cerrada", async ({
    page,
  }) => {
    await expect(page.locator(".grid-stats")).toBeHidden();
    await expect(page.locator("#hoja-publicaciones")).toBeHidden();
    await expect(page.locator(".pk-state")).toHaveText("Pendientes · 1 de 3");
  });

  test("las flechas cambian de publicación sin mover la página; la cabecera y la barra se quedan fijas al bajar", async ({
    page,
  }) => {
    await page.evaluate(() => window.scrollTo(0, 300));
    const y0 = await page.evaluate(() => window.scrollY);
    await page.getByRole("button", { name: "Publicación siguiente" }).click();
    await expect(page.locator(".pk-state")).toHaveText("Pendientes · 2 de 3");
    expect(await page.evaluate(() => window.scrollY)).toBe(y0);
    await page.evaluate(() => window.scrollTo(0, 900));
    // La cabecera (menú + título) nunca se esconde y el selector queda pegado justo debajo.
    const cab = (await page.locator(".topbar").boundingBox())!;
    const sel = (await page.locator(".picker").boundingBox())!;
    expect(Math.abs(cab.y)).toBeLessThanOrEqual(1);
    await expect(page.locator(".topbar .menu-btn")).toBeInViewport();
    await expect(page.locator(".topbar h1")).toBeInViewport();
    expect(Math.abs(sel.y - (cab.y + cab.height))).toBeLessThanOrEqual(1);
  });

  test("la hoja se abre, elegir una publicación la cierra y no mueve la página", async ({
    page,
  }) => {
    await page.evaluate(() => window.scrollTo(0, 300));
    await page.locator(".picker-main").click();
    const hoja = page.locator("#hoja-publicaciones");
    await expect(hoja).toBeVisible();
    await hoja.getByRole("button", { name: /Descanso activo/ }).click();
    await expect(hoja).toBeHidden();
    await expect(page.locator(".pk-state")).toHaveText("Pendientes · 3 de 3");
    expect(await page.evaluate(() => window.scrollY)).toBe(300);
    await page.locator(".picker-main").click();
    await page.keyboard.press("Escape");
    await expect(hoja).toBeHidden();
  });

  test("con pocas publicaciones, la hoja crece para que el desplegable se vea entero y a su altura", async ({
    page,
  }) => {
    await page.getByRole("tab", { name: /^Rechazadas/ }).click(); // una sola publicación
    await page.locator(".picker-main").click();
    const hoja = page.locator("#hoja-publicaciones");
    for (const nombre of [/Estado/, /Ordenar por/]) {
      const boton = hoja.getByRole("button", { name: nombre });
      await boton.click();
      const lista = hoja.getByRole("listbox");
      await expect(lista).toBeVisible();
      // La hoja se reajusta en el siguiente cuadro: se espera a que el diseño esté quieto antes de medir.
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      );
      const b = (await boton.boundingBox())!;
      const l = (await lista.boundingBox())!;
      const h = (await hoja.boundingBox())!;
      // Justo debajo del botón, del mismo ancho y dentro de la hoja y de la pantalla.
      expect(Math.abs(l.x - b.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(l.width - b.width)).toBeLessThanOrEqual(1);
      expect(l.y).toBeGreaterThanOrEqual(b.y + b.height);
      expect(l.y + l.height).toBeLessThanOrEqual(h.y + h.height + 1);
      expect(l.y + l.height).toBeLessThanOrEqual(800);
      expect(l.x).toBeGreaterThanOrEqual(0);
      await page.keyboard.press("Escape");
    }
    await expect(hoja).toBeVisible(); // Escape cerró solo el desplegable
  });

  test("al aprobar se pasa a la siguiente publicación", async ({ page }) => {
    await page.getByRole("button", { name: "Publicación siguiente" }).click();
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await expect(page.getByText(/Aprobada: pasa a la cola/)).toBeVisible();
    await expect(page.locator(".pk-state")).toHaveText("Pendientes · 2 de 2");
    await expect(page.getByLabel("Texto de la publicación", { exact: true })).toHaveValue(
      /Descanso activo/,
    );
  });
});

test.describe("bandeja: se nota lo editable y la vista ampliada", () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.getByRole("button", { name: /3 ejercicios/ })).toBeVisible();
  });

  test("sin tarjetas de recuento y con lápiz en los campos editables", async ({ page }) => {
    await expect(page.locator(".grid-stats")).toHaveCount(0);
    await expect(page.locator(".field.editable")).toHaveCount(3); // texto, texto alternativo y fecha
    await expect(page.locator(".field.editable .icono-lapiz").first()).toBeVisible();
    await expect(page.getByText(/Describe la imagen para quien no puede verla/)).toBeVisible();
    // En una pantalla ancha el formulario está al lado: el lápiz de la vista previa no hace falta.
    await expect(
      page.getByRole("button", { name: "Editar el texto de la publicación" }),
    ).toBeHidden();
  });

  test("el borde de un campo editable se ilumina al pasar el ratón; el bloqueado no", async ({
    page,
  }) => {
    const area = page.getByLabel("Texto de la publicación", { exact: true });
    const color = (l: typeof area) => l.evaluate((e) => getComputedStyle(e).borderColor);
    const antes = await color(area);
    await area.hover();
    // El borde cambia con una pequeña transición: se espera a que termine.
    await expect.poll(() => color(area)).not.toBe(antes);
    const medio = page.getByLabel("Medio (no editable)");
    const m1 = await color(medio);
    await medio.hover({ force: true });
    await page.waitForTimeout(400);
    expect(await color(medio)).toBe(m1);
  });

  test("ampliar muestra la publicación a pantalla completa; se cierra con el botón o con Escape", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Ampliar la publicación a pantalla completa" }).click();
    const dialogo = page.getByRole("dialog", { name: "Publicación en pantalla completa" });
    await expect(dialogo).toBeVisible();
    const caja = (await dialogo.boundingBox())!;
    expect([caja.x, caja.y]).toEqual([0, 0]);
    expect(Math.round(caja.width)).toBe(1600);
    expect(Math.round(caja.height)).toBe(900);
    // La foto sale más grande que en la vista normal (320 px) y cabe entera en la pantalla.
    const ig = (await page.locator(".detalle-card.ampliada .ig").boundingBox())!;
    expect(ig.width).toBeGreaterThan(400);
    expect(ig.height).toBeLessThan(900 + 400); // la tarjeta puede desplazarse, pero la foto no la sobrepasa
    // Se puede escribir y aprobar desde aquí; al salir, lo escrito sigue.
    await page
      .getByLabel("Texto de la publicación", { exact: true })
      .fill("Texto escrito en pantalla completa");
    await page.getByRole("button", { name: "Salir de la pantalla completa" }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByLabel("Texto de la publicación", { exact: true })).toHaveValue(
      "Texto escrito en pantalla completa",
    );
    await page.getByRole("button", { name: "Ampliar la publicación a pantalla completa" }).click();
    await page.keyboard.press("Escape");
    await expect(dialogo).toBeHidden();
  });

  test("en pantalla completa se puede aprobar y pasa a la siguiente sin salir", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Ampliar la publicación a pantalla completa" }).click();
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await expect(page.getByText(/Aprobada: pasa a la cola/)).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "Publicación en pantalla completa" }),
    ).toBeVisible();
    await expect(page.getByLabel("Texto de la publicación", { exact: true })).toHaveValue(
      /Rutina de 5 minutos/,
    );
  });
});

test.describe("bandeja en pantalla estrecha: lápiz en la vista previa", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("no hay botón de ampliar y el lápiz lleva el foco al texto", async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    await expect(page.locator(".picker-main")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Ampliar la publicación a pantalla completa" }),
    ).toBeHidden();
    const lapiz = page.getByRole("button", { name: "Editar el texto de la publicación" });
    await expect(lapiz).toBeVisible();
    await lapiz.click();
    const area = page.getByLabel("Texto de la publicación", { exact: true });
    await expect(area).toBeFocused();
    await expect(area).toBeInViewport();
  });

  test("el texto de la vista previa se distingue como zona con su propio desplazamiento", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/inbox");
    const cap = page.locator(".ig-cap").first();
    const estilo = await cap.evaluate((e) => {
      const c = getComputedStyle(e);
      return { fondo: c.backgroundColor, sombra: c.boxShadow, desplaza: c.scrollBehavior };
    });
    expect(estilo.sombra).not.toBe("none");
    expect(estilo.desplaza).toBe("smooth");
    expect(estilo.fondo).not.toBe("rgba(0, 0, 0, 0)");
  });
});

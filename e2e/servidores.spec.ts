// Pruebas de extremo a extremo de servidores, catálogo y ajustes (FE-4).
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

test.beforeEach(async ({ page }) => {
  await conSesion(page);
});

test("servidores: lista, explora herramientas y añade uno externo con declaración", async ({
  page,
}) => {
  // Para añadir un servidor EXTERNO hace falta tener el 2FA (doc 20 §3.5): se activa en «Mi cuenta» y
  // se navega por el menú (sin recargar, porque los datos de ejemplo viven en memoria).
  await page.goto("/settings/account");
  // El 2FA es un interruptor; al titular solo se le permite la aplicación, así que va directo a la contraseña.
  await page.getByRole("switch", { name: "Verificación en dos pasos" }).click();
  const dosPasos = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
  // Primero la contraseña (reautenticación); después aparece la clave y el código.
  await dosPasos.getByLabel("Contraseña", { exact: true }).fill("mi-clave");
  await dosPasos.getByRole("button", { name: "Continuar" }).click();
  await dosPasos.getByLabel("Código de 6 dígitos").fill("123456");
  await dosPasos.getByRole("button", { name: "Verificar y activar" }).click();
  await dosPasos.getByRole("button", { name: "Hecho" }).click();
  await page.getByRole("link", { name: "Mis servidores MCP" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Servidores MCP" })).toBeVisible();
  await expect(page.getByText("Plataforma").first()).toBeVisible();

  // Explorar herramientas y ver el esquema.
  await page.getByRole("button", { name: "Explorar" }).first().click();
  await expect(page.getByText("schedule_instagram_post")).toBeVisible();

  // Añadir servidor: el botón queda desactivado hasta cumplir la declaración.
  await page.getByRole("button", { name: "+ Añadir servidor" }).click();
  const modal = page.getByRole("dialog", { name: "Añadir servidor MCP" });
  await expect(modal.getByRole("button", { name: "Aceptar y añadir" })).toBeDisabled();
  await modal.getByLabel("Nombre").fill("Servidor de prueba");
  await modal
    .getByLabel("URL del servidor (externo, HTTPS)")
    .fill("https://mcp.otro-ejemplo.org/mcp");
  await modal.getByLabel("Token del servidor").fill("secreto");
  await modal.getByRole("checkbox").check();
  await modal
    .getByLabel("Confirma con tu contraseña para firmar la declaración")
    .fill("mi-contraseña");
  await modal.getByRole("button", { name: "Aceptar y añadir" }).click({ timeout: 5000 });
  await expect(page.getByText("Declaración registrada y servidor añadido")).toBeVisible();
  await expect(page.getByText("Servidor de prueba")).toBeVisible();
});

test("sin 2FA: el buzón de avisos lo recomienda y no deja añadir un servidor externo", async ({
  page,
}) => {
  await page.goto("/servers");
  // La recomendación ya no es una franja: vive en el buzón de avisos (ADR-032).
  await page.getByRole("button", { name: /^Avisos/ }).click();
  await expect(
    page.getByRole("region", { name: "Avisos" }).getByText(/activa la verificación en dos pasos/),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "+ Añadir servidor" }).click();
  const modal = page.getByRole("dialog", { name: "Añadir servidor MCP" });
  await expect(modal.getByText(/debes activar antes la verificación en dos pasos/)).toBeVisible();
  await expect(modal.getByLabel("Nombre")).toHaveCount(0);
});

test("preferencias: el plazo de la papelera es 30 días por defecto y se puede cambiar", async ({
  page,
}) => {
  await page.goto("/settings/preferences");
  const selector = page.getByLabel("Eliminar de la papelera a los");
  await expect(selector).toHaveValue("30");
  await selector.selectOption("60");
  await expect(page.getByText("Plazo de la papelera guardado")).toBeVisible();
  await expect(selector).toHaveValue("60");
});

test("catálogo: solo el servidor multiuso; se configura por módulos", async ({ page }) => {
  await page.goto("/catalog");
  await expect(page.getByText("Servidor multiuso")).toBeVisible();
  await expect(page.getByText(/RecuperaFit/)).toHaveCount(0);
  await page.getByRole("button", { name: "Configurar" }).click();
  // Cada multiuso hace UNA cosa: nombre + función (con el servidor real, al crearlo se abre su pestaña «Módulos»).
  const modal = page.getByRole("dialog", { name: "Configurar servidor multiuso" });
  await modal.getByLabel("Nombre del servidor").fill("Mis notas");
  await modal.getByLabel("Qué hará este servidor").selectOption({ label: "Notas y recordatorios" });
  await expect(modal).toContainText("save_note, list_notes");
  await modal.getByRole("button", { name: "Crear y configurar" }).click();
  await expect(page.getByText("Servidor creado: rellena ahora sus datos")).toBeVisible();
});

test("tokens: crear un token lo muestra una sola vez y revocar uno existente", async ({ page }) => {
  // Sin 2FA no se puede crear un token (doc 20 §3.5): primero se muestra el motivo.
  await page.goto("/settings/tokens");
  await page.getByRole("button", { name: "+ Nuevo token" }).click();
  await expect(
    page.getByRole("dialog").getByText(/debes activar antes la verificación en dos pasos/),
  ).toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("Nombre del token")).toHaveCount(0);
  // Se activa el 2FA en «Mi cuenta» y se vuelve por el menú (sin recargar: los datos viven en memoria).
  await page
    .getByRole("dialog")
    .getByRole("link", { name: /Mi cuenta/ })
    .click();
  // El 2FA es un interruptor; al titular solo se le permite la aplicación, así que va directo a la contraseña.
  await page.getByRole("switch", { name: "Verificación en dos pasos" }).click();
  const dosPasos = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
  // Primero la contraseña (reautenticación); después aparece la clave y el código.
  await dosPasos.getByLabel("Contraseña", { exact: true }).fill("mi-clave");
  await dosPasos.getByRole("button", { name: "Continuar" }).click();
  await dosPasos.getByLabel("Código de 6 dígitos").fill("123456");
  await dosPasos.getByRole("button", { name: "Verificar y activar" }).click();
  await dosPasos.getByRole("button", { name: "Hecho" }).click();
  await page.getByRole("link", { name: "Tokens y conexión", exact: true }).click();
  await page.getByRole("button", { name: "+ Nuevo token" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Crear token" }).click();
  const valorNuevo = page.getByRole("dialog", { name: "Token creado" });
  await expect(valorNuevo.getByTestId("token-nuevo")).toHaveText(/^jah_ejemplo_[0-9a-f]{32}$/);
  // La «X» de cierre se VE (tiene tamaño) y cabe dentro de la ventana, también en un móvil estrecho.
  for (const ancho of [1280, 360]) {
    await page.setViewportSize({ width: ancho, height: 700 });
    const caja = await valorNuevo.getByRole("button", { name: "Cerrar" }).boundingBox();
    const ventana = await valorNuevo.boundingBox();
    expect(caja && caja.width >= 24 && caja.height >= 24).toBe(true);
    expect(caja && ventana && caja.x + caja.width <= ventana.x + ventana.width).toBe(true);
    expect(caja && caja.x + caja.width <= ancho).toBe(true);
  }
  // Lo que destaca es «Copiar token»; «Ya lo he copiado» es el cierre, sin protagonismo.
  await expect(valorNuevo.getByRole("button", { name: "Copiar token" })).toHaveClass(/primary/);
  await expect(valorNuevo.getByRole("button", { name: "Ya lo he copiado" })).not.toHaveClass(
    /primary/,
  );
  await valorNuevo.getByRole("button", { name: "Ya lo he copiado" }).click();
  await expect(page.getByTestId("token-nuevo")).toHaveCount(0);
  await page.getByRole("button", { name: /Revocar: Claude Code/ }).click();
  // Segunda confirmación antes de revocar.
  const confirmar = page.getByRole("dialog", { name: "Revocar token" });
  await expect(confirmar).toContainText("Dejará de valer al instante");
  await confirmar.getByRole("button", { name: "Revocar" }).click();
  await expect(page.getByText("Token revocado")).toBeVisible();
});

for (const tema of ["light", "dark"] as const) {
  test(`accesibilidad (${tema}): ajustes, catálogo y modal de añadir servidor`, async ({
    page,
  }) => {
    await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
    const revisar = async () => {
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      return r.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.help}`);
    };
    for (const ruta of ["/settings/tokens", "/settings/preferences", "/catalog"]) {
      await page.goto(ruta);
      await page.locator("#contenido").waitFor();
      expect(await revisar(), ruta).toEqual([]);
    }
    await page.goto("/catalog");
    await page.getByRole("button", { name: "Configurar" }).click();
    await page
      .getByRole("dialog")
      .getByLabel("Qué hará este servidor")
      .selectOption({ label: "Instagram" });
    expect(await revisar(), "modal multiuso").toEqual([]);
    await page.goto("/servers");
    await page.getByRole("button", { name: "+ Añadir servidor" }).click();
    await page.getByRole("dialog").waitFor();
    expect(await revisar(), "modal").toEqual([]);
  });
}

test.describe("página de un servidor", () => {
  test("desde la lista se llega a su página; las pestañas se manejan con el teclado", async ({
    page,
  }) => {
    await page.goto("/servers");
    await page.getByRole("link", { name: "Gestionar" }).first().click();
    await expect(page).toHaveURL(/\/servers\/s-instagram$/);
    await expect(
      page.getByRole("heading", { level: 2, name: "Instagram RecuperaFit" }),
    ).toBeVisible();
    await expect(page.getByText("/mcp/instagram").first()).toBeVisible();
    // La barra lateral sigue marcando «Servidores MCP» y la cabecera, su título.
    await expect(page.getByRole("heading", { level: 1, name: "Servidores MCP" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Mis servidores MCP" }).first()).toHaveAttribute(
      "aria-current",
      "page",
    );
    const resumen = page.getByRole("tab", { name: "Resumen" });
    await resumen.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Herramientas" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "Herramientas" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("schedule_instagram_post")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("tab", { name: "Resumen" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // Volver a la lista.
    await page.getByRole("link", { name: "← Mis servidores MCP" }).click();
    await expect(page).toHaveURL(/\/servers$/);
  });

  test("permisos por herramienta: el interruptor bloquea una herramienta y la marca", async ({
    page,
  }) => {
    await page.goto("/servers/s-instagram");
    await page.getByRole("tab", { name: "Herramientas" }).click();
    const interruptor = page.getByRole("switch", {
      name: "Permitir a los agentes la herramienta «schedule_instagram_post»",
    });
    await expect(interruptor).toBeChecked();
    await interruptor.click();
    await expect(interruptor).not.toBeChecked();
    await expect(page.getByText("Permisos guardados")).toBeVisible();
    await expect(page.getByText("Bloqueada para los agentes")).toBeVisible();
    await expect(page.getByText(/Solo están permitidas las marcadas/)).toBeVisible();
    await page.getByRole("button", { name: "Permitir todas, también las futuras" }).click();
    await expect(interruptor).toBeChecked();
    await expect(page.getByText("Bloqueada para los agentes")).toHaveCount(0);
  });

  test("actividad y bandeja del servidor", async ({ page }) => {
    await page.goto("/servers/s-instagram");
    await page.getByRole("tab", { name: "Actividad" }).click();
    const region = page.getByRole("region", { name: "Actividad de «Instagram RecuperaFit»" });
    await expect(region.getByRole("row")).toHaveCount(6);
    await page.getByRole("button", { name: "Cargar más" }).click();
    await expect(region.getByRole("row")).toHaveCount(9);
    await page.getByRole("tab", { name: "Bandeja" }).click();
    await expect(page.getByText("Pendientes de aprobar")).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir a la bandeja" })).toHaveAttribute(
      "href",
      "/inbox",
    );
  });

  test("ajustes: anota la fecha del token sin terminal y cambia el nombre", async ({ page }) => {
    await page.goto("/servers/s-instagram");
    await page.getByRole("tab", { name: "Ajustes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "le quedan" })).toBeVisible();
    await page.getByLabel("Fecha de emisión").fill("2099-01-01");
    await page.getByRole("button", { name: "Guardar" }).nth(1).click();
    await expect(page.getByText(/Esa fecha no vale/)).toBeVisible();
    await page.getByRole("button", { name: "Borrar la fecha" }).click();
    await expect(page.getByText(/Sin fecha anotada/)).toBeVisible();
    await page.getByLabel("Nombre").fill("Mi Instagram");
    await page.getByRole("button", { name: "Guardar" }).first().click();
    await expect(page.getByRole("heading", { level: 2, name: "Mi Instagram" })).toBeVisible();
  });

  test("desconectar pide confirmación y se vuelve a conectar", async ({ page }) => {
    await page.goto("/servers/s-instagram");
    await page.getByRole("button", { name: "Desconectar" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByText("¿Desconectar este servidor?")).toBeVisible();
    await dialogo.getByRole("button", { name: "Desconectar" }).click();
    await expect(page.getByText("Servidor desconectado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Conectar" })).toBeVisible();
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(page.getByRole("button", { name: "Desconectar" })).toBeVisible();
  });

  test("eliminar: dos confirmaciones y el nombre exacto; vuelve a la lista", async ({ page }) => {
    await page.goto("/servers/s-instagram");
    await page.getByRole("button", { name: "Eliminar servidor…" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByText(/Publicaciones pendientes de aprobar/)).toBeVisible();
    await dialogo.getByRole("button", { name: "Continuar" }).click();
    const borrar = dialogo.getByRole("button", { name: "Eliminar para siempre" });
    await expect(borrar).toBeDisabled();
    await dialogo.getByLabel(/Escribe/).fill("Instagram RecuperaFit");
    await borrar.click();
    await expect(page).toHaveURL(/\/servers$/);
  });

  test("un servidor que no existe lo dice", async ({ page }) => {
    await page.goto("/servers/no-existe");
    await expect(page.getByText("Este servidor no existe o no es tuyo.")).toBeVisible();
  });

  test("accesibilidad: sin incidencias en el resumen ni en las herramientas (claro y oscuro)", async ({
    page,
  }) => {
    for (const tema of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: tema });
      await page.goto("/servers/s-instagram");
      await page.waitForSelector("html[data-listo]");
      for (const pestana of ["Resumen", "Herramientas", "Actividad", "Bandeja", "Ajustes"]) {
        await page.getByRole("tab", { name: pestana }).click();
        await page.getByRole("tabpanel").waitFor();
        const r = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze();
        expect(
          r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`),
          `${tema} · ${pestana}`,
        ).toEqual([]);
      }
    }
  });
});

test.describe("reconfirmar un servidor externo que cambió (BE-6, 6.6)", () => {
  /** Activa el 2FA en «Mi cuenta» y vuelve a la lista por el menú (los datos de ejemplo viven en memoria). */
  async function conDosPasos(page: import("@playwright/test").Page) {
    await page.goto("/settings/account");
    // El 2FA es un interruptor; al titular solo se le permite la aplicación, así que va directo a la contraseña.
    await page.getByRole("switch", { name: "Verificación en dos pasos" }).click();
    const dosPasos = page.getByRole("dialog", { name: "Activar la verificación en dos pasos" });
    await dosPasos.getByLabel("Contraseña", { exact: true }).fill("mi-clave");
    await dosPasos.getByRole("button", { name: "Continuar" }).click();
    await dosPasos.getByLabel("Código de 6 dígitos").fill("123456");
    await dosPasos.getByRole("button", { name: "Verificar y activar" }).click();
    await dosPasos.getByRole("button", { name: "Hecho" }).click();
    await page.getByRole("link", { name: "Mis servidores MCP" }).click();
  }

  test("la lista lo marca, se ve qué cambió y al firmar de nuevo desaparece el aviso", async ({
    page,
  }) => {
    await conDosPasos(page);
    const fila = page.getByRole("row").filter({ hasText: "Notas externas" });
    await expect(fila.getByText("Reconfirmar")).toBeVisible();
    await fila.getByRole("link", { name: "Gestionar" }).click();
    await expect(page.getByText(/ha cambiado sus herramientas/)).toBeVisible();
    await page.getByRole("button", { name: "Ver qué cambió y reconfirmar" }).click();
    const modal = page.getByRole("dialog", { name: "Reconfirmar servidor externo" });
    await expect(modal.getByText("exportar_todo")).toBeVisible();
    await expect(modal.getByRole("button", { name: "Reconfirmar" })).toBeDisabled();
    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual(
      [],
    );
    await modal.getByRole("checkbox").check();
    await modal
      .getByLabel("Confirma con tu contraseña para firmar la declaración")
      .fill("mi-contraseña");
    await modal.getByRole("button", { name: "Reconfirmar" }).click();
    await expect(page.getByText("Servidor reconfirmado")).toBeVisible();
    await expect(page.getByText(/ha cambiado sus herramientas/)).toHaveCount(0);
  });
});

test.describe("control del titular sobre los externos (BE-6, 6.8)", () => {
  test("el titular desactiva un servidor de otra persona y bloquea un dominio", async ({
    page,
  }) => {
    await page.goto("/servers");
    const region = page.getByRole("region", { name: "Servidores externos de todas las personas" });
    await expect(region.getByText("marta@ejemplo.com")).toBeVisible();
    await region.getByRole("button", { name: "Desactivar: Notas de Marta" }).click();
    const modal = page.getByRole("dialog", { name: "Desactivar este servidor para todos" });
    await expect(modal.getByRole("checkbox")).toHaveCount(0);
    await modal.getByRole("button", { name: "Desactivar" }).click();
    await expect(region.getByText("Desactivado por el titular")).toBeVisible();

    await page.getByLabel("Dominio a bloquear").fill("ejemplo.org");
    await page.getByRole("button", { name: "Bloquear dominio" }).click();
    await expect(page.getByRole("region", { name: "Dominios bloqueados" })).toBeVisible();
    // El servidor «Ejemplo genérico» (mcp.ejemplo.org) queda marcado en la lista.
    await expect(
      page.getByRole("row").filter({ hasText: "Ejemplo genérico" }).getByText("Dominio bloqueado"),
    ).toBeVisible();

    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual(
      [],
    );
  });

  test("una persona normal no ve el control", async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() =>
      sessionStorage.setItem(
        "jah-sesion-demo",
        JSON.stringify({
          correo: "usuario@ejemplo.com",
          nombre: "Usuario",
          rol: "user",
          permisos: [],
        }),
      ),
    );
    await page.goto("/servers");
    await expect(page.getByRole("heading", { name: "Servidores MCP" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Control de servidores externos" })).toHaveCount(
      0,
    );
  });
});

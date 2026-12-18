// FE-6 · Calidad transversal: barrido de TODAS las pantallas (sin desbordes horizontales y sin NINGUNA
// incidencia de axe, ni siquiera las menores) en escritorio y móvil, claro/oscuro y español/inglés.
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PUBLICAS = [
  "/",
  "/docs",
  "/docs/como-funciona",
  "/aprender",
  "/aprender/conectar-claude-code",
  "/login",
  "/register?i=demo-token",
  "/suspended?estado=suspended",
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
  "/no-existe",
];
const PANEL = [
  "/inbox",
  "/history",
  "/servers",
  "/servers/s-instagram",
  "/catalog",
  "/settings/account",
  "/settings/preferences",
  "/settings/tokens",
  "/settings/privacy",
  "/help",
  "/admin/users",
  "/admin/invitations",
  "/admin/moderation",
];
const SESION = {
  correo: "titular@ejemplo.com",
  nombre: "Titular",
  rol: "owner",
  permisos: [
    "users_view",
    "users_manage",
    "moderation_view",
    "moderation_manage",
    "invitations_send",
    "invitations_manage",
  ],
};

const COMBINACIONES = [
  { nombre: "escritorio · claro · español", ancho: 1280, alto: 800, tema: "light", idioma: "es" },
  { nombre: "escritorio · oscuro · inglés", ancho: 1280, alto: 800, tema: "dark", idioma: "en" },
  { nombre: "móvil · claro · español", ancho: 375, alto: 760, tema: "light", idioma: "es" },
  { nombre: "móvil · oscuro · inglés", ancho: 375, alto: 760, tema: "dark", idioma: "en" },
] as const;

async function revisar(page: Page, ruta: string) {
  await page.goto(ruta);
  await page.waitForSelector("html[data-listo]");
  // Con sesión abierta, «/login» redirige a la bandeja: se espera a que la pantalla de destino esté pintada
  // (si no, el análisis podría pillar el instante en blanco de la redirección).
  await page.waitForSelector("main", { timeout: 4000 }).catch(() => undefined);
  await page.waitForTimeout(150);
  const ancho = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ventana: window.innerWidth,
  }));
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return {
    desborde: ancho.scroll > ancho.ventana + 1 ? `${ancho.scroll} > ${ancho.ventana}` : null,
    incidencias: r.violations.map((v) => `${v.impact}: ${v.id}`),
  };
}

for (const c of COMBINACIONES) {
  test(`barrido de todas las pantallas · ${c.nombre}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const contexto = await browser.newContext({ viewport: { width: c.ancho, height: c.alto } });
    const page = await contexto.newPage();
    await page.addInitScript(
      ([tema, idioma, sesion]) => {
        localStorage.setItem("jah-theme", tema);
        localStorage.setItem("jah-lang", idioma);
        sessionStorage.setItem("jah-sesion-demo", JSON.stringify(sesion));
      },
      [c.tema, c.idioma, SESION] as const,
    );
    const problemas: string[] = [];
    for (const ruta of [...PUBLICAS, ...PANEL]) {
      const r = await revisar(page, ruta);
      if (r.desborde) problemas.push(`${ruta}: desborde horizontal ${r.desborde}`);
      for (const i of r.incidencias) problemas.push(`${ruta}: ${i}`);
    }
    await contexto.close();
    expect(problemas).toEqual([]);
  });
}

test("móvil: el botón ☰ se ve (su icono tiene tamaño) y abre el menú en cajón", async ({
  browser,
}) => {
  const contexto = await browser.newContext({ viewport: { width: 375, height: 760 } });
  const page = await contexto.newPage();
  await page.addInitScript(
    (sesion) => sessionStorage.setItem("jah-sesion-demo", JSON.stringify(sesion)),
    SESION,
  );
  await page.goto("/inbox");
  const boton = page.getByRole("button", { name: "Abrir menú" });
  await expect(boton).toBeVisible();
  const icono = await boton.locator("svg").boundingBox();
  expect(icono!.width).toBeGreaterThanOrEqual(16);
  expect(icono!.height).toBeGreaterThanOrEqual(16);
  await boton.click();
  await expect(page.locator("#barra-lateral")).toHaveClass(/open/);
  await expect(page.getByRole("link", { name: "Historial" })).toBeVisible();
  await contexto.close();
});

test("las tablas con scroll se pueden recorrer con el teclado y tienen nombre", async ({
  browser,
}) => {
  const contexto = await browser.newContext({ viewport: { width: 375, height: 760 } });
  const page = await contexto.newPage();
  await page.addInitScript(
    (sesion) => sessionStorage.setItem("jah-sesion-demo", JSON.stringify(sesion)),
    SESION,
  );
  await page.goto("/history");
  const region = page.getByRole("region", { name: "Historial" });
  await expect(region).toBeVisible();
  await region.focus();
  await expect(region).toBeFocused();
  await contexto.close();
});

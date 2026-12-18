// Pruebas de extremo a extremo de «Usuarios» y de quién ve la administración (doc 20 §3.10).
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { conSesion } from "./ayudas";

test.describe("quién ve la administración (nunca por error)", () => {
  test("un administrador que solo puede VER usuarios ve «Ver», no «Gestionar», y su ficha es de consulta", async ({
    page,
  }) => {
    await conSesion(page, "lector");
    await page.goto("/admin/users");
    await expect(page.getByText("Mostrando 10 de 41 usuarios")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Gestionar:/ })).toHaveCount(0);
    await page.getByLabel("Buscar por nombre o correo").fill("ana.lopez@");
    await page.getByRole("button", { name: "Ver: Ana López" }).click();
    const modal = page.getByRole("dialog", { name: "Ana López" });
    await expect(modal.getByText(/permiso es de solo ver/)).toBeVisible();
    await expect(modal.getByRole("radio", { name: "Administrador" })).toHaveCount(0);
    await page.goto("/admin/moderation");
    await expect(page).toHaveURL(/\/inbox$/);
  });

  test("el titular ve Usuarios, Invitaciones y Moderación", async ({ page }) => {
    await conSesion(page);
    await page.goto("/inbox");
    for (const nombre of ["Usuarios", "Invitaciones", "Moderación"]) {
      await expect(page.getByRole("link", { name: nombre })).toBeVisible();
    }
  });

  test("un administrador solo con Moderación: ve Moderación, no Invitaciones ni Usuarios, y esas rutas le devuelven a la bandeja", async ({
    page,
  }) => {
    await conSesion(page, "moderador");
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: "Moderación" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Invitaciones" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/inbox$/);
    await page.goto("/admin/invitations");
    await expect(page).toHaveURL(/\/inbox$/);
    await page.goto("/admin/moderation");
    await expect(page).toHaveURL(/\/admin\/moderation$/);
  });

  test("un administrador solo con Invitaciones: al revés", async ({ page }) => {
    await conSesion(page, "invitador");
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: "Invitaciones" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Moderación" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0);
    await page.goto("/admin/moderation");
    await expect(page).toHaveURL(/\/inbox$/);
  });

  test("un usuario normal no ve la sección «Administración» ni entra en ninguna ruta", async ({
    page,
  }) => {
    await conSesion(page, "user");
    await page.goto("/inbox");
    await expect(page.getByText("Administración", { exact: true })).toHaveCount(0);
    for (const ruta of ["/admin/users", "/admin/invitations", "/admin/moderation"]) {
      await page.goto(ruta);
      await expect(page).toHaveURL(/\/inbox$/);
    }
  });
});

test.describe("pantalla Usuarios (titular)", () => {
  test.beforeEach(async ({ page }) => {
    await conSesion(page);
    await page.goto("/admin/users");
    await expect(page.getByText("Mostrando 10 de 41 usuarios")).toBeVisible();
  });

  test("buscador y paginación", async ({ page }) => {
    await page.getByLabel("Buscar por nombre o correo").fill("alvaro");
    await expect(page.getByText("Mostrando 2 de 2 usuarios")).toBeVisible();
    await page.getByLabel("Buscar por nombre o correo").fill("");
    await page.getByLabel("Mostrar", { exact: true }).selectOption("50");
    await expect(page.getByText("Mostrando 41 de 41 usuarios")).toBeVisible();
    await page.getByLabel("Mostrar", { exact: true }).selectOption("10");
    await page.getByRole("button", { name: "Mostrar 10 más" }).click();
    await expect(page.getByText("Mostrando 20 de 41 usuarios")).toBeVisible();
  });

  test("dar y quitar el rol de administrador", async ({ page }) => {
    await page.getByLabel("Buscar por nombre o correo").fill("ana.lopez@");
    await page.getByRole("button", { name: "Gestionar: Ana López" }).click();
    const modal = page.getByRole("dialog", { name: "Ana López" });
    await modal.getByRole("radio", { name: "Administrador" }).check();
    await modal.getByRole("checkbox", { name: "Puede invitar a gente" }).check();
    await modal.getByLabel("El permiso caduca en:").selectOption("1 semana");
    // Cambiar el rol de alguien pide confirmar la contraseña (se gasta con cada cambio).
    await modal.getByLabel("Tu contraseña", { exact: true }).fill("mi-clave");
    await modal.getByRole("button", { name: "Guardar permisos" }).click();
    await expect(page.getByText("Permisos guardados")).toBeVisible();
    await expect(
      page.getByText(/Administrador \(Invitaciones \(gestionar\) · hasta/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Gestionar: Ana López" }).click();
    await page.getByRole("dialog").getByRole("radio", { name: "Usuario", exact: true }).check();
    await page.getByRole("dialog").getByLabel("Tu contraseña", { exact: true }).fill("mi-clave");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar permisos" }).click();
    await expect(page.getByRole("row", { name: /Ana López/ })).not.toContainText("Administrador");
  });
});

for (const tema of ["light", "dark"] as const) {
  test(`accesibilidad (${tema}): Usuarios y su ventana de gestión`, async ({ page }) => {
    await conSesion(page);
    await page.addInitScript((t) => localStorage.setItem("jah-theme", t), tema);
    const revisar = async () => {
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      return r.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map(
          (v) => `${v.id}: ${v.help} ${JSON.stringify(v.nodes.map((n) => n.html.slice(0, 120)))}`,
        );
    };
    await page.goto("/admin/users");
    await expect(page.getByText("Mostrando 10 de 41 usuarios")).toBeVisible();
    expect(await revisar(), "lista").toEqual([]);
    await page.getByLabel("Buscar por nombre o correo").fill("ana.lopez@");
    await page.getByRole("button", { name: "Gestionar: Ana López" }).click();
    await page.getByRole("dialog").getByRole("radio", { name: "Administrador" }).check();
    expect(await revisar(), "ventana").toEqual([]);
    // Con los permisos por área y nivel a la vista (todos marcados y la caducidad con hora).
    for (const area of [
      "Puede ver usuarios",
      "Puede revisar la moderación",
      "Puede invitar a gente",
    ])
      await page.getByRole("dialog").getByRole("checkbox", { name: area }).check();
    await page.getByRole("dialog").getByLabel("El permiso caduca en:").selectOption("Personalizar");
    expect(await revisar(), "ventana con permisos").toEqual([]);
    await page.goto("/admin/invitations");
    await page.getByRole("button", { name: "+ Invitar" }).click();
    await page
      .getByRole("dialog")
      .getByRole("radio", { name: /Administrador/ })
      .check();
    expect(await revisar(), "ventana de invitar").toEqual([]);
  });
}

test.describe("pantalla Invitaciones", () => {
  test("el titular invita, ve el código una sola vez y se actualizan los topes", async ({
    page,
  }) => {
    await conSesion(page);
    await page.goto("/admin/invitations");
    await expect(page.getByText(/Invitaciones pendientes: 1 de 10/)).toBeVisible();
    await page.getByRole("button", { name: "+ Invitar" }).click();
    const modal = page.getByRole("dialog", { name: "Invitar a una persona" });
    await modal.getByLabel("Correo electrónico", { exact: true }).fill("nueva@ejemplo.com");
    await modal.getByLabel("Caduca").selectOption("5");
    await modal.getByRole("button", { name: "Crear y enviar enlace" }).click();
    await expect(page.getByTestId("codigo-invitacion")).toHaveText(/^JAH-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    await page.getByRole("button", { name: "Hecho" }).click();
    await expect(page.getByText("nueva@ejemplo.com")).toBeVisible();
    await expect(page.getByText(/Invitaciones pendientes: 2 de 10/)).toBeVisible();
  });

  test("un administrador con el permiso de invitar entra; el de solo moderación no", async ({
    page,
  }) => {
    await conSesion(page, "invitador");
    await page.goto("/admin/invitations");
    await expect(page.getByRole("button", { name: "+ Invitar" })).toBeVisible();
    await conSesion(page, "moderador");
    await page.goto("/admin/invitations");
    await expect(page).toHaveURL(/\/inbox$/);
  });
});

test.describe("pantalla Moderación", () => {
  test("un administrador con el permiso de moderar revisa un caso y baja el contador del menú", async ({
    page,
  }) => {
    await conSesion(page, "moderador");
    await page.goto("/admin/moderation");
    const menu = page.getByRole("link", { name: /Moderación/ });
    await expect(menu).toContainText("3");
    await page.getByRole("button", { name: "Revisar: ana@ejemplo.com" }).click();
    const modal = page.getByRole("dialog", { name: "Revisar caso" });
    await modal.getByRole("button", { name: "Bloquear cuenta" }).click();
    await expect(modal.getByRole("alert")).toContainText("La motivación es obligatoria");
    await modal.getByLabel(/Motivación/).fill("Datos personales de un tercero");
    await modal.getByRole("button", { name: "Bloquear cuenta" }).click();
    await expect(page.getByText("Cuenta bloqueada tras revisión humana")).toBeVisible();
    await expect(menu).toContainText("2");
  });

  test("quien solo puede invitar no ve la moderación ni su contador", async ({ page }) => {
    await conSesion(page, "invitador");
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: /Moderación/ })).toHaveCount(0);
    await page.goto("/admin/moderation");
    await expect(page).toHaveURL(/\/inbox$/);
  });
});

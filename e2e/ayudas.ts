// Common helpers for the browser tests.
import { expect, type Page } from "@playwright/test";

/** Sample session types. */
export type TipoSesion = "owner" | "user" | "moderador" | "invitador" | "lector";

const SESIONES = {
  owner: {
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
  },
  user: { correo: "usuario@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] },
  moderador: {
    correo: "moderador@ejemplo.com",
    nombre: "Moderador",
    rol: "admin",
    permisos: ["moderation_view", "moderation_manage"],
  },
  invitador: {
    correo: "invitador@ejemplo.com",
    nombre: "Invitador",
    rol: "admin",
    permisos: ["invitations_send", "invitations_manage"],
  },
  // Administrator who can only VIEW the users list (without managing).
  lector: {
    correo: "lector@ejemplo.com",
    nombre: "Lector",
    rol: "admin",
    permisos: ["users_view"],
  },
} as const;

/**
 * Leaves a sample session open BEFORE loading the page (equivalent to having signed in).
 * By default it is the owner; there are also a regular user and administrators with a single permission.
 */
export async function conSesion(page: Page, tipo: TipoSesion = "owner") {
  await page.addInitScript(
    (u) => sessionStorage.setItem("jah-sesion-demo", JSON.stringify(u)),
    SESIONES[tipo],
  );
}

/** Chooses an agent in "Connect your agent" (custom dropdown): opens the list and clicks the option starting with that name. */
export async function elegirAgente(page: Page, nombre: string) {
  await page.locator("#ca-agente").click();
  const opcion = page.getByRole("option", { name: new RegExp(`^${nombre}`) });
  // ChatGPT is enabled once OAuth is known to be active: wait for the option to stop being disabled.
  await expect(opcion).not.toHaveAttribute("aria-disabled", "true");
  await opcion.click();
}

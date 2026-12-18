// Ayudas comunes de las pruebas de navegador.
import type { Page } from "@playwright/test";

/** Tipos de sesión de ejemplo (doc 20 §3.10). */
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
  // Administrador que solo puede VER la lista de usuarios (sin gestionar).
  lector: {
    correo: "lector@ejemplo.com",
    nombre: "Lector",
    rol: "admin",
    permisos: ["users_view"],
  },
} as const;

/**
 * Deja una sesión de ejemplo abierta ANTES de cargar la página (equivale a haber iniciado sesión).
 * Por defecto es el titular; también hay usuario normal y administradores con un solo permiso.
 */
export async function conSesion(page: Page, tipo: TipoSesion = "owner") {
  await page.addInitScript(
    (u) => sessionStorage.setItem("jah-sesion-demo", JSON.stringify(u)),
    SESIONES[tipo],
  );
}

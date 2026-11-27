// Ayudas comunes de las pruebas de navegador.
import type { Page } from "@playwright/test";

/** Tipos de sesión de ejemplo (doc 20 §3.10). */
export type TipoSesion = "owner" | "user" | "moderador" | "invitador";

const SESIONES = {
  owner: {
    correo: "titular@ejemplo.com",
    nombre: "Titular",
    rol: "owner",
    permisos: ["invitations", "moderation"],
  },
  user: { correo: "usuario@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] },
  moderador: {
    correo: "moderador@ejemplo.com",
    nombre: "Moderador",
    rol: "admin",
    permisos: ["moderation"],
  },
  invitador: {
    correo: "invitador@ejemplo.com",
    nombre: "Invitador",
    rol: "admin",
    permisos: ["invitations"],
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

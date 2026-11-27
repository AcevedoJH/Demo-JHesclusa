// Ayudas comunes de las pruebas de navegador.
import type { Page } from "@playwright/test";

/** Deja una sesión de ejemplo abierta ANTES de cargar la página (equivale a haber iniciado sesión). */
export async function conSesion(page: Page, rol: "admin" | "user" = "admin") {
  const usuario = {
    correo: rol === "admin" ? "titular@ejemplo.com" : "usuario@ejemplo.com",
    nombre: rol === "admin" ? "Titular" : "Usuario",
    rol,
  };
  await page.addInitScript(
    (u) => sessionStorage.setItem("jah-sesion-demo", JSON.stringify(u)),
    usuario,
  );
}

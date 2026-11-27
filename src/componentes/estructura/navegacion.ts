/**
 * Menú de navegación del panel (barra lateral). Un solo sitio con las rutas, su texto y el
 * título de cada pantalla, para no repetirlo en varios componentes.
 */
import type { ClaveTexto } from "@/i18n/es";

export interface ElementoMenu {
  ruta: string;
  /** Clave del texto del menú. */
  texto: ClaveTexto;
  /** Clave del título de la pantalla (cabecera). */
  titulo: ClaveTexto;
  /** Si muestra el contador de publicaciones pendientes. */
  contador?: boolean;
}

/** Pantallas para cualquier persona con sesión. */
export const MENU_GENERAL: readonly ElementoMenu[] = [
  { ruta: "/inbox", texto: "nav_inbox", titulo: "title_inbox", contador: true },
  { ruta: "/history", texto: "nav_history", titulo: "title_history" },
  { ruta: "/servers", texto: "nav_servers", titulo: "title_servers" },
  { ruta: "/catalog", texto: "nav_catalog", titulo: "title_catalog" },
  { ruta: "/settings", texto: "nav_settings", titulo: "title_settings" },
  { ruta: "/account", texto: "nav_account", titulo: "title_account" },
];

/** Pantallas solo para administradores. */
export const MENU_ADMIN: readonly ElementoMenu[] = [
  { ruta: "/admin/invitations", texto: "nav_invites", titulo: "title_invites" },
  { ruta: "/admin/moderation", texto: "nav_moderation", titulo: "title_moderation" },
];

/** Busca el elemento del menú de una ruta (para el título de la cabecera). */
export function elementoDeRuta(ruta: string): ElementoMenu | undefined {
  return [...MENU_GENERAL, ...MENU_ADMIN].find(
    (e) => ruta === e.ruta || ruta.startsWith(`${e.ruta}/`),
  );
}

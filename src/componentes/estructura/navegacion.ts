/**
 * Menú de navegación del panel (barra lateral). Un solo sitio con las rutas, su texto y el
 * título de cada pantalla, para no repetirlo en varios componentes.
 */
import type { ClaveTexto } from "@/i18n/es";
import type { ComponentType } from "react";
import {
  IconoAjustes,
  IconoAyuda,
  IconoBandeja,
  IconoCatalogo,
  IconoCuenta,
  IconoHistorial,
  IconoInvitar,
  IconoModeracion,
  IconoServidor,
  IconoUsuarios,
} from "@/componentes/ui/Iconos";
import type { Usuario } from "@/datos/tipos";
import { cumple, type Requisito } from "@/lib/permisos";

export interface ElementoMenu {
  ruta: string;
  /** Clave del texto del menú. */
  texto: ClaveTexto;
  /** Clave del título de la pantalla (cabecera). */
  titulo: ClaveTexto;
  /** Contador que muestra junto al texto: publicaciones pendientes o casos de moderación abiertos. */
  contador?: "bandeja" | "moderacion";
  /** Lo que se exige para verla (solo la administración); sin valor = cualquier persona con sesión. */
  requiere?: Requisito;
  /** Icono que se ve solo cuando el menú está colapsado. */
  icono: ComponentType;
}

/** Pantallas para cualquier persona con sesión. */
export const MENU_GENERAL: readonly ElementoMenu[] = [
  {
    ruta: "/inbox",
    icono: IconoBandeja,
    texto: "nav_inbox",
    titulo: "title_inbox",
    contador: "bandeja",
  },
  { ruta: "/history", icono: IconoHistorial, texto: "nav_history", titulo: "title_history" },
  { ruta: "/servers", icono: IconoServidor, texto: "nav_servers", titulo: "title_servers" },
  { ruta: "/catalog", icono: IconoCatalogo, texto: "nav_catalog", titulo: "title_catalog" },
  { ruta: "/settings", icono: IconoAjustes, texto: "nav_settings", titulo: "title_settings" },
  { ruta: "/account", icono: IconoCuenta, texto: "nav_account", titulo: "title_account" },
  { ruta: "/help", icono: IconoAyuda, texto: "nav_help", titulo: "title_help" },
];

/**
 * Pantallas de administración. «Usuarios» es solo del titular; «Invitaciones» y «Moderación» las ven
 * el titular y los administradores delegados que tengan ese permiso (doc 20 §3.10).
 */
export const MENU_ADMIN: readonly ElementoMenu[] = [
  {
    ruta: "/admin/users",
    icono: IconoUsuarios,
    texto: "nav_users",
    titulo: "title_users",
    requiere: "owner",
  },
  {
    ruta: "/admin/invitations",
    icono: IconoInvitar,
    texto: "nav_invites",
    titulo: "title_invites",
    requiere: "invitations",
  },
  {
    ruta: "/admin/moderation",
    icono: IconoModeracion,
    texto: "nav_moderation",
    titulo: "title_moderation",
    contador: "moderacion",
    requiere: "moderation",
  },
];

/** Elementos de administración que esta persona puede ver. */
export function menuAdminPara(usuario: Usuario): ElementoMenu[] {
  return MENU_ADMIN.filter((e) => !e.requiere || cumple(usuario, e.requiere));
}

/** ¿Puede esta persona entrar en esta ruta? (las de fuera de /admin las puede ver cualquiera con sesión) */
export function rutaPermitida(usuario: Usuario, ruta: string): boolean {
  if (!ruta.startsWith("/admin")) return true;
  const e = elementoDeRuta(ruta);
  // Una ruta de administración desconocida solo la abre el titular.
  return cumple(usuario, e?.requiere ?? "owner");
}

/** Busca el elemento del menú de una ruta (para el título de la cabecera). */
export function elementoDeRuta(ruta: string): ElementoMenu | undefined {
  return [...MENU_GENERAL, ...MENU_ADMIN].find(
    (e) => ruta === e.ruta || ruta.startsWith(`${e.ruta}/`),
  );
}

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
  IconoEscudo,
  IconoHistorial,
  IconoInvitar,
  IconoLlave,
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

/** Grupo plegable del menú: un título que se despliega y, dentro, varias pantallas. */
export interface GrupoMenu {
  /** Identificador estable del grupo (para el `id` del contenido y para recordar si está abierto). */
  id: string;
  texto: ClaveTexto;
  icono: ComponentType;
  hijos: readonly ElementoMenu[];
}

/** Una entrada del menú: una pantalla o un grupo plegable. */
export type EntradaMenu = ElementoMenu | GrupoMenu;

export function esGrupo(e: EntradaMenu): e is GrupoMenu {
  return "hijos" in e;
}

/**
 * «Ajustes» (desplegable): todo lo de la persona y su cuenta en un solo sitio, con una página por tema
 * (pedido del titular, 2026-11-29). Así se pueden añadir opciones sin mezclar cosas.
 */
export const GRUPO_AJUSTES: GrupoMenu = {
  id: "ajustes",
  texto: "nav_settings",
  icono: IconoAjustes,
  hijos: [
    {
      ruta: "/settings/account",
      icono: IconoCuenta,
      texto: "nav_account",
      titulo: "title_account",
    },
    {
      ruta: "/settings/preferences",
      icono: IconoAjustes,
      texto: "nav_preferences",
      titulo: "title_preferences",
    },
    { ruta: "/settings/tokens", icono: IconoLlave, texto: "nav_tokens", titulo: "title_tokens" },
    {
      ruta: "/settings/privacy",
      icono: IconoEscudo,
      texto: "nav_privacy",
      titulo: "title_privacy",
    },
  ],
};

/** Pantallas para cualquier persona con sesión. */
export const MENU_GENERAL: readonly EntradaMenu[] = [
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
  GRUPO_AJUSTES,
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
  // Se «aplanan» los grupos: las pantallas de dentro también tienen título.
  const planas: ElementoMenu[] = [
    ...MENU_GENERAL.flatMap((e) => (esGrupo(e) ? e.hijos : [e])),
    ...MENU_ADMIN,
  ];
  return planas.find((e) => ruta === e.ruta || ruta.startsWith(`${e.ruta}/`));
}

/** ¿Es esta ruta una de las pantallas del grupo? (para marcarlo y abrirlo) */
export function rutaEnGrupo(grupo: GrupoMenu, ruta: string): boolean {
  return grupo.hijos.some((h) => ruta === h.ruta || ruta.startsWith(`${h.ruta}/`));
}

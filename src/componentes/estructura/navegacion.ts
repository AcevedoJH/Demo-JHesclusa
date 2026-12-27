/**
 * Panel navigation menu (sidebar). A single place with the routes, their text and the
 * title of each screen, so it is not repeated in several components.
 */
import { DEMO_PUBLICA } from "@/configuracion/demo";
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
import { CATEGORIAS_SERVIDOR, type CategoriaServidor } from "@/lib/categoriasServidor";
import { cumple, type Requisito } from "@/lib/permisos";

export interface ElementoMenu {
  ruta: string;
  /** Menu text key. */
  texto: ClaveTexto;
  /** Screen title key (header). */
  titulo: ClaveTexto;
  /** Counter shown next to the text: pending publications or open moderation cases. */
  contador?: "bandeja" | "moderacion";
  /** What is required to see it (administration only); no value = any signed-in person. */
  requiere?: Requisito;
  /** Icon seen only when the menu is collapsed. */
  icono: ComponentType;
}

/** Collapsible menu group: a title that expands and, inside, several screens. */
export interface GrupoMenu {
  /** Stable identifier of the group (for the content's `id` and to remember whether it is open). */
  id: string;
  texto: ClaveTexto;
  icono: ComponentType;
  hijos: readonly ElementoMenu[];
}

/** A menu entry: a screen or a collapsible group. */
export type EntradaMenu = ElementoMenu | GrupoMenu;

export function esGrupo(e: EntradaMenu): e is GrupoMenu {
  return "hijos" in e;
}

/**
 * "Settings" (dropdown): everything about the person and their account in one place, with one page per topic.
 * This way options can be added without mixing things.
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

/** Screens for any signed-in person. */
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
 * Administration screens. "Users" is owner-only; "Invitations" and "Moderation" are seen by
 * the owner and delegated administrators with that permission.
 */
export const MENU_ADMIN: readonly ElementoMenu[] = [
  {
    ruta: "/admin/users",
    icono: IconoUsuarios,
    texto: "nav_users",
    titulo: "title_users",
    requiere: "users_view",
  },
  {
    ruta: "/admin/invitations",
    icono: IconoInvitar,
    texto: "nav_invites",
    titulo: "title_invites",
    requiere: "invitations_send",
  },
  {
    ruta: "/admin/moderation",
    icono: IconoModeracion,
    texto: "nav_moderation",
    titulo: "title_moderation",
    contador: "moderacion",
    requiere: "moderation_view",
  },
  {
    ruta: "/admin/reports",
    icono: IconoEscudo,
    texto: "nav_reports",
    titulo: "title_reports",
    requiere: "moderation_view",
  },
];

/**
 * General menu computed from the sections.
 *   - "Social networks" (the former "Inbox", `/inbox`) only appears if there is a connected server of that category.
 *   - Each other category with connected servers (Email, Calendar…) adds its own section, right after.
 * Without loaded sections (`null`: tests or first load) the usual fixed menu is returned.
 */
export function menuGeneralPara(categorias: readonly CategoriaServidor[] | null): EntradaMenu[] {
  if (categorias === null) return [...MENU_GENERAL];
  const resultado: EntradaMenu[] = [];
  for (const entrada of MENU_GENERAL) {
    if (!esGrupo(entrada) && entrada.ruta === "/inbox") {
      if (categorias.includes("social")) resultado.push(entrada);
      // The sections of the other categories go right after "Social networks", in the fixed order.
      for (const categoria of categorias) {
        if (categoria === "social") continue;
        resultado.push({
          ruta: `/section/${categoria}`,
          icono: IconoServidor,
          texto: `cat_${categoria}`,
          titulo: `cat_${categoria}`,
        });
      }
    } else resultado.push(entrada);
  }
  return resultado;
}

/** Public demo: it is visible that there is an administration, but not what is in it. */
const ADMIN_EN_DEMO: ElementoMenu = {
  ruta: "/admin/users",
  icono: IconoEscudo,
  texto: "demoAdminTitle",
  titulo: "nav_admin",
};

/** Administration items this person can see. */
export function menuAdminPara(usuario: Usuario): ElementoMenu[] {
  if (DEMO_PUBLICA) return [ADMIN_EN_DEMO];
  return MENU_ADMIN.filter((e) => !e.requiere || cumple(usuario, e.requiere));
}

/** Can this person enter this route? (those outside /admin can be seen by anyone signed in) */
export function rutaPermitida(usuario: Usuario, ruta: string): boolean {
  if (!ruta.startsWith("/admin")) return true;
  // In the public demo those routes only show the "administrators only" notice.
  if (DEMO_PUBLICA) return true;
  const e = elementoDeRuta(ruta);
  // An unknown administration route is only opened by the owner.
  return cumple(usuario, e?.requiere ?? "owner");
}

/** Finds a route's menu item (for the header title). */
export function elementoDeRuta(ruta: string): ElementoMenu | undefined {
  if (DEMO_PUBLICA && ruta.startsWith("/admin")) return ADMIN_EN_DEMO;
  // Groups are "flattened": the screens inside also have a title.
  const planas: ElementoMenu[] = [
    ...MENU_GENERAL.flatMap((e) => (esGrupo(e) ? e.hijos : [e])),
    ...MENU_ADMIN,
  ];
  const fija = planas.find((e) => ruta === e.ruta || ruta.startsWith(`${e.ruta}/`));
  if (fija) return fija;
  // Category sections (`/section/correo`…) are not in the fixed menu: they are recognised by their route.
  const m = /^\/section\/([a-z]+)$/.exec(ruta);
  const categoria = CATEGORIAS_SERVIDOR.find((c) => c === m?.[1]);
  return categoria
    ? { ruta, icono: IconoServidor, texto: `cat_${categoria}`, titulo: `cat_${categoria}` }
    : undefined;
}

/** Is this route one of the group's screens? (to mark and open it) */
export function rutaEnGrupo(grupo: GrupoMenu, ruta: string): boolean {
  return grupo.hijos.some((h) => ruta === h.ruta || ruta.startsWith(`${h.ruta}/`));
}

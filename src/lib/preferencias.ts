/**
 * User interface preferences (theme and language).
 * They are stored in localStorage: they are the user's choices,
 * not tracking cookies. All access goes inside try/catch because
 * storage can be blocked (private mode, browser settings…).
 */

import { SCRIPT_ARRANQUE_ACCESIBILIDAD } from "./accesibilidad";
import { SCRIPT_ARRANQUE_LADO } from "./ladoControles";

/** Possible themes: light, dark or whatever the operating system uses. */
export type Tema = "light" | "dark" | "system";

/** Available languages. To add one: a new dictionary in src/i18n and here. */
export type Idioma = "es" | "en";

/** Keys under which each preference is stored (the same as the mockup). */
export const CLAVE_TEMA = "jah-theme";
export const CLAVE_IDIOMA = "jah-lang";
/** Side menu: "collapsed" or "fixed" (the default). */
export const CLAVE_MENU = "jah-menu";

/** "Settings" menu group: "open" or "closed" if the person folded or unfolded it by hand; with no value, it follows the screen. */
export const CLAVE_GRUPO_AJUSTES = "jah-grupo-ajustes";

/**
 * Last server chosen in each section's selector. It is stored in the browser, one per category
 * (for example "jah-servidor-social"); if that server no longer exists, the section goes back to the first.
 */
export const claveServidorElegido = (categoria: string): string => `jah-servidor-${categoria}`;

/** Reads a value from storage; returns null if it does not exist or cannot be read. */
export function leerAlmacen(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

/** Stores a value; if storage fails, the interface keeps working the same. */
export function guardarAlmacen(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* no storage: the preference lasts only while the page is open */
  }
}

/** Turns a stored text into a valid Theme (anything else = "system"). */
export function normalizarTema(valor: string | null): Tema {
  return valor === "light" || valor === "dark" ? valor : "system";
}

/** Turns a stored text into a valid Language (Spanish by default). */
export function normalizarIdioma(valor: string | null): Idioma {
  return valor === "en" ? "en" : "es";
}

/**
 * Applies the theme to the document. With "system" the attribute is removed and the
 * system preference rules (see tokens.css).
 */
export function aplicarTema(tema: Tema): void {
  const raiz = document.documentElement;
  if (tema === "system") raiz.removeAttribute("data-theme");
  else raiz.setAttribute("data-theme", tema);
}

/**
 * Script that runs BEFORE painting the page (it goes in <head>). It sets the stored theme and
 * language so there is no colour flicker. It is a text because it is
 * inserted as-is into the HTML; it must work on its own, importing nothing.
 */
export const SCRIPT_ARRANQUE = `
(function () {
  try {
    var t = localStorage.getItem("${CLAVE_TEMA}");
    if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
    var l = localStorage.getItem("${CLAVE_IDIOMA}");
    document.documentElement.lang = l === "en" ? "en" : "es";
  } catch (e) { /* sin almacenamiento: se queda el valor por defecto */ }
  ${SCRIPT_ARRANQUE_ACCESIBILIDAD}
  ${SCRIPT_ARRANQUE_LADO}
})();
`;

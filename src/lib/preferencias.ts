/**
 * Preferencias de interfaz del usuario (tema e idioma).
 * Se guardan en localStorage (documento 10, sección 8): son elecciones del usuario,
 * no cookies de seguimiento. Todo acceso va dentro de try/catch porque el
 * almacenamiento puede estar bloqueado (modo privado, ajustes del navegador…).
 */

import { SCRIPT_ARRANQUE_ACCESIBILIDAD } from "./accesibilidad";
import { SCRIPT_ARRANQUE_LADO } from "./ladoControles";

/** Temas posibles: claro, oscuro o el que use el sistema operativo. */
export type Tema = "light" | "dark" | "system";

/** Idiomas disponibles. Para añadir uno: nuevo diccionario en src/i18n y aquí. */
export type Idioma = "es" | "en";

/** Claves con las que se guarda cada preferencia (las mismas que la maqueta). */
export const CLAVE_TEMA = "jah-theme";
export const CLAVE_IDIOMA = "jah-lang";
/** Menú lateral: «collapsed» (colapsado) o «fixed» (fijo, el valor por defecto). */
export const CLAVE_MENU = "jah-menu";

/** Grupo «Ajustes» del menú: «open» o «closed» si la persona lo plegó o desplegó a mano; sin valor, sigue a la pantalla. */
export const CLAVE_GRUPO_AJUSTES = "jah-grupo-ajustes";

/**
 * Último servidor elegido en el selector de cada sección (ADR-030). Se guarda en el navegador, uno por categoría
 * (por ejemplo «jah-servidor-social»); si ese servidor ya no existe, la sección vuelve al primero.
 */
export const claveServidorElegido = (categoria: string): string => `jah-servidor-${categoria}`;

/** Lee un valor del almacenamiento; devuelve null si no existe o no se puede leer. */
export function leerAlmacen(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

/** Guarda un valor; si el almacenamiento falla, la interfaz sigue funcionando igual. */
export function guardarAlmacen(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* sin almacenamiento: la preferencia solo dura mientras la página esté abierta */
  }
}

/** Convierte un texto guardado en un Tema válido (cualquier otra cosa = «system»). */
export function normalizarTema(valor: string | null): Tema {
  return valor === "light" || valor === "dark" ? valor : "system";
}

/** Convierte un texto guardado en un Idioma válido (por defecto, español). */
export function normalizarIdioma(valor: string | null): Idioma {
  return valor === "en" ? "en" : "es";
}

/**
 * Aplica el tema al documento. Con «system» se quita el atributo y manda
 * la preferencia del sistema (ver tokens.css).
 */
export function aplicarTema(tema: Tema): void {
  const raiz = document.documentElement;
  if (tema === "system") raiz.removeAttribute("data-theme");
  else raiz.setAttribute("data-theme", tema);
}

/**
 * Script que se ejecuta ANTES de pintar la página (va en <head>). Pone el tema y el
 * idioma guardados para que no haya parpadeo de colores. Es un texto porque se
 * inserta tal cual en el HTML; debe funcionar solo, sin importar nada.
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

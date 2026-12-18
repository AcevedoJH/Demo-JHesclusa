/**
 * Interface accessibility (Preferences): fewer animations, high contrast, text size and density.
 * The truth lives in the account (`preferences.accessibility`); here it is APPLIED to the document with `data-*` attributes on
 * <html> that `tokens.css` reads, and a copy is kept in the browser (`jah-a11y`) so the startup script
 * sets it BEFORE painting and there is no flicker. Without a session (access, public site) the device's copy applies.
 */
import type { PreferenciasAccesibilidad } from "@/datos/tipos";

export const CLAVE_ACCESIBILIDAD = "jah-a11y";

export const ACCESIBILIDAD_POR_DEFECTO: PreferenciasAccesibilidad = {
  reducirMovimiento: false,
  contrasteAlto: false,
  tamanoTexto: "normal",
  densidad: "comfortable",
};

/** Sets (or removes) the attributes on <html>. The default leaves no attribute, so the base CSS stays intact. */
export function aplicarAccesibilidad(a: PreferenciasAccesibilidad): void {
  const raiz = document.documentElement;
  const poner = (nombre: string, valor: string | null) => {
    if (valor === null) raiz.removeAttribute(nombre);
    else raiz.setAttribute(nombre, valor);
  };
  poner("data-motion", a.reducirMovimiento ? "reduce" : null);
  poner("data-contrast", a.contrasteAlto ? "high" : null);
  poner("data-text", a.tamanoTexto === "normal" ? null : a.tamanoTexto);
  poner("data-density", a.densidad === "compact" ? "compact" : null);
}

/** Saves the device's copy (for flicker-free startup). If storage fails, nothing happens. */
export function guardarCopiaAccesibilidad(a: PreferenciasAccesibilidad): void {
  try {
    localStorage.setItem(CLAVE_ACCESIBILIDAD, JSON.stringify(a));
  } catch {
    /* no storage: it lasts only while the page is open */
  }
}

/** Applies and saves the copy, all together (what is done on reading the account and on changing an option). */
export function fijarAccesibilidad(a: PreferenciasAccesibilidad): void {
  aplicarAccesibilidad(a);
  guardarCopiaAccesibilidad(a);
}

/** Text inserted in the startup script: it reads the copy and sets the attributes before the first paint. */
export const SCRIPT_ARRANQUE_ACCESIBILIDAD = `
  try {
    var a = JSON.parse(localStorage.getItem("${CLAVE_ACCESIBILIDAD}") || "null");
    if (a) {
      var h = document.documentElement;
      if (a.reducirMovimiento === true) h.setAttribute("data-motion", "reduce");
      if (a.contrasteAlto === true) h.setAttribute("data-contrast", "high");
      if (a.tamanoTexto === "large" || a.tamanoTexto === "xlarge") h.setAttribute("data-text", a.tamanoTexto);
      if (a.densidad === "compact") h.setAttribute("data-density", "compact");
    }
  } catch (e) { /* copia ilegible: se queda el aspecto normal */ }
`;

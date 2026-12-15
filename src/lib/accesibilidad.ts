/**
 * Accesibilidad de la interfaz (Preferencias, punto 7): menos animaciones, contraste alto, tamaño de texto y densidad.
 * La verdad vive en la cuenta (`preferences.accessibility`); aquí se APLICA al documento con atributos `data-*` en
 * <html> que lee `tokens.css`, y se guarda una copia en el navegador (`jah-a11y`) para que el script de arranque la
 * ponga ANTES de pintar y no haya parpadeo. Sin sesión (acceso, sitio público) vale la copia del dispositivo.
 */
import type { PreferenciasAccesibilidad } from "@/datos/tipos";

export const CLAVE_ACCESIBILIDAD = "jah-a11y";

export const ACCESIBILIDAD_POR_DEFECTO: PreferenciasAccesibilidad = {
  reducirMovimiento: false,
  contrasteAlto: false,
  tamanoTexto: "normal",
  densidad: "comfortable",
};

/** Pone (o quita) los atributos en <html>. Lo normal no deja atributo, así el CSS base queda intacto. */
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

/** Guarda la copia del dispositivo (para el arranque sin parpadeo). Si el almacenamiento falla, no pasa nada. */
export function guardarCopiaAccesibilidad(a: PreferenciasAccesibilidad): void {
  try {
    localStorage.setItem(CLAVE_ACCESIBILIDAD, JSON.stringify(a));
  } catch {
    /* sin almacenamiento: solo dura mientras la página esté abierta */
  }
}

/** Aplica y guarda la copia, todo junto (lo que se hace al leer la cuenta y al cambiar una opción). */
export function fijarAccesibilidad(a: PreferenciasAccesibilidad): void {
  aplicarAccesibilidad(a);
  guardarCopiaAccesibilidad(a);
}

/** Texto que se inserta en el script de arranque: lee la copia y pone los atributos antes del primer pintado. */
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

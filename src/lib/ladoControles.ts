/**
 * Lado de los controles del sitio público (doc 35, 2026-12-17): «derecha» (por defecto) o «izquierda».
 *
 * Es UN solo ajuste con DOS interruptores sincronizados (`InterruptorLado`): uno al final del menú móvil y otro en el
 * panel del botón flotante de accesibilidad. Con «izquierda»:
 *  - en móvil (≤ 800 px) la cabecera se invierte: ☰ e idioma a la izquierda y la marca a la derecha, y el menú se abre
 *    y alinea a la izquierda;
 *  - en cualquier pantalla, el botón de accesibilidad pasa a la esquina de abajo a la izquierda.
 *
 * Cómo funciona:
 *  - El lado vive en `<html data-menu-lado="izquierda">` (sin el atributo = derecha); el CSS (`app.css`) hace el resto.
 *  - Se guarda en el navegador (`jah-menu-lado`). El script de arranque lo aplica ANTES de pintar (sin parpadeo).
 *  - Al cambiar se avisa con un evento de `window`, para que todos los interruptores abiertos se pongan al día
 *    (`useLado`, en `InterruptorLado.tsx`, se suscribe con `suscribirLado`). Este módulo no usa React: también lo
 *    importa el script de arranque del layout, que se ejecuta en el servidor.
 *  - `cambiarLado` anima el cambio con la técnica FLIP: mide dónde estaban las piezas, cambia el lado y las desliza
 *    desde su sitio antiguo al nuevo. Con «menos movimiento» (sistema o accesibilidad) cambia sin animar.
 */
export type Lado = "derecha" | "izquierda";
export const CLAVE_LADO = "jah-menu-lado";
const EVENTO = "jah-lado";

/** Lo que manda es el atributo de <html> (lo pone el arranque y cada cambio). */
export function ladoActual(): Lado {
  if (typeof document === "undefined") return "derecha";
  return document.documentElement.getAttribute("data-menu-lado") === "izquierda"
    ? "izquierda"
    : "derecha";
}

/** Aplica el lado sin animar, lo guarda y avisa a los interruptores. */
export function fijarLado(lado: Lado): void {
  const html = document.documentElement;
  if (lado === "izquierda") html.setAttribute("data-menu-lado", "izquierda");
  else html.removeAttribute("data-menu-lado");
  try {
    localStorage.setItem(CLAVE_LADO, lado);
  } catch {
    /* sin almacenamiento: vale para esta visita */
  }
  window.dispatchEvent(new Event(EVENTO));
}

function menosMovimiento(): boolean {
  return (
    document.documentElement.getAttribute("data-motion") === "reduce" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/** Piezas que cambian de sitio: marca, idioma y ☰ de la cabecera, y el botón de accesibilidad. */
const PIEZAS =
  ".sitio-cabecera .sitio-marca, .sitio-cabecera .sitio-prefs, .sitio-menu-boton, .a11y-flotante";

/** Cambia el lado deslizando cada pieza desde su posición antigua (FLIP: First, Last, Invert, Play). */
export function cambiarLado(lado: Lado): void {
  const piezas = Array.from(document.querySelectorAll<HTMLElement>(PIEZAS));
  const antes = piezas.map((p) => p.getBoundingClientRect().left); // First
  fijarLado(lado); // Last
  if (menosMovimiento()) return;
  piezas.forEach((p, i) => {
    const dx = (antes[i] ?? 0) - p.getBoundingClientRect().left; // Invert
    if (dx && typeof p.animate === "function")
      p.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], {
        duration: 380,
        easing: "cubic-bezier(.2,.8,.3,1)",
      }); // Play
  });
}

/** Para `useSyncExternalStore`: avisa cuando cambia el lado. Devuelve la función que deja de escuchar. */
export function suscribirLado(aviso: () => void): () => void {
  window.addEventListener(EVENTO, aviso);
  return () => window.removeEventListener(EVENTO, aviso);
}

/** Trozo del script de arranque (`preferencias.ts`): aplica el lado guardado antes del primer pintado. */
export const SCRIPT_ARRANQUE_LADO = `
  try {
    if (localStorage.getItem("${CLAVE_LADO}") === "izquierda") document.documentElement.setAttribute("data-menu-lado", "izquierda");
  } catch (e) { /* sin almacenamiento: derecha */ }`;

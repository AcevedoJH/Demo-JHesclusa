/**
 * Side of the public site's controls: "derecha" (right, the default) or "izquierda" (left).
 *
 * It is ONE setting with TWO synchronised switches (`InterruptorLado`): one at the end of the mobile menu and another in the
 * floating accessibility button's panel. With "izquierda":
 *  - on mobile (≤ 800 px) the header is mirrored: ☰ and language on the left and the brand on the right, and the menu opens
 *    and aligns to the left;
 *  - on any screen, the accessibility button moves to the bottom-left corner.
 *
 * How it works:
 *  - The side lives in `<html data-menu-lado="izquierda">` (without the attribute = right); the CSS (`app.css`) does the rest.
 *  - It is stored in the browser (`jah-menu-lado`). The startup script applies it BEFORE painting (no flicker).
 *  - On changing, a `window` event is fired so all open switches update
 *    (`useLado`, in `InterruptorLado.tsx`, subscribes with `suscribirLado`). This module does not use React: the layout's
 *    startup script, which runs on the server, also imports it.
 *  - `cambiarLado` animates the change with the FLIP technique: it measures where the pieces were, changes the side and slides them
 *    from their old place to the new one. With "reduced motion" (system or accessibility) it changes without animating.
 */
export type Lado = "derecha" | "izquierda";
export const CLAVE_LADO = "jah-menu-lado";
const EVENTO = "jah-lado";

/** What rules is the attribute on <html> (set by startup and by each change). */
export function ladoActual(): Lado {
  if (typeof document === "undefined") return "derecha";
  return document.documentElement.getAttribute("data-menu-lado") === "izquierda"
    ? "izquierda"
    : "derecha";
}

/** Applies the side without animating, stores it and notifies the switches. */
export function fijarLado(lado: Lado): void {
  const html = document.documentElement;
  if (lado === "izquierda") html.setAttribute("data-menu-lado", "izquierda");
  else html.removeAttribute("data-menu-lado");
  try {
    localStorage.setItem(CLAVE_LADO, lado);
  } catch {
    /* no storage: it holds for this visit */
  }
  window.dispatchEvent(new Event(EVENTO));
}

function menosMovimiento(): boolean {
  return (
    document.documentElement.getAttribute("data-motion") === "reduce" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/** Pieces that change place: brand, language and ☰ of the header, and the accessibility button. */
const PIEZAS =
  ".sitio-cabecera .sitio-marca, .sitio-cabecera .sitio-prefs, .sitio-menu-boton, .a11y-flotante";

/** Changes the side by sliding each piece from its old position (FLIP: First, Last, Invert, Play). */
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

/** For `useSyncExternalStore`: notifies when the side changes. Returns the function that stops listening. */
export function suscribirLado(aviso: () => void): () => void {
  window.addEventListener(EVENTO, aviso);
  return () => window.removeEventListener(EVENTO, aviso);
}

/** Piece of the startup script (`preferencias.ts`): applies the stored side before the first paint. */
export const SCRIPT_ARRANQUE_LADO = `
  try {
    if (localStorage.getItem("${CLAVE_LADO}") === "izquierda") document.documentElement.setAttribute("data-menu-lado", "izquierda");
  } catch (e) { /* sin almacenamiento: derecha */ }`;

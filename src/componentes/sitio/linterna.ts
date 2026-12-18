/**
 * "Flashlight" of the public site: on moving the mouse over a card, a blue glow follows it INSIDE.
 *
 * How it works (in two halves):
 * 1. This handler stores the pointer's position, relative to the card, in the CSS variables `--mx` and `--my`.
 * 2. Each card's CSS (`::after` or a light `<span>`) paints a `radial-gradient` centred on
 *    `var(--mx) var(--my)` and only shows it with `:hover`.
 *
 * It is set ONCE on the root container (home page and `MarcoPublico`): the event bubbles up from the card and here we look,
 * with `closest`, for the nearest card of this list. This way no handler per card is needed.
 *
 * RULE: every new card with a flashlight is added to `TARJETAS_CON_LINTERNA`. If it only has the CSS, the light stays
 * still in the centre (this happened with the documentation lists until 17/12). SVG drawings (the home page's
 * diagram and the services orbit) use their own version, because inside an SVG the coordinates are different.
 */
export const TARJETAS_CON_LINTERNA = [
  ".sitio-pasos li", // "How it works"
  ".sitio-rejilla li", // "What you can do"
  ".sitio-hoja-col", // roadmap
  ".sitio-esquema-enlace a", // link under the hero diagram
  ".sitio-principios", // "Principles" plate
  ".sitio-lista-paginas li", // documentation and tutorial lists
  ".esq2-nodo", // protection diagram (security doc)
  ".a11y-panel", // panel of the floating accessibility button
].join(", ");

export function seguirLinterna(e: React.PointerEvent<HTMLElement>) {
  const tarjeta = (e.target as Element).closest<HTMLElement>(TARJETAS_CON_LINTERNA);
  if (!tarjeta) return;
  const r = tarjeta.getBoundingClientRect();
  tarjeta.style.setProperty("--mx", `${e.clientX - r.left}px`);
  tarjeta.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/**
 * Version for SVG drawings: it moves the centre of a radial gradient (`<radialGradient gradientUnits="userSpaceOnUse">`)
 * to the mouse position, converted to the SVG's own coordinates with `getScreenCTM().inverse()`. The boxes using
 * it carry a `.destello` rectangle on top, visible only with `:hover` (CSS).
 */
export function moverDestelloSvg(e: React.PointerEvent<SVGSVGElement>, idDegradado: string) {
  const svg = e.currentTarget;
  // The id must not contain ":" (those of `useId()` do: remove them first with `.replace(/:/g, "")`).
  const g = svg.querySelector(`#${idDegradado}`);
  const m = svg.getScreenCTM();
  if (!g || !m) return;
  const punto = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  g.setAttribute("cx", String(punto.x));
  g.setAttribute("cy", String(punto.y));
}

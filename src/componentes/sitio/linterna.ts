/**
 * «Linterna» del sitio público: al mover el ratón sobre una tarjeta, un resplandor azul la sigue POR DENTRO.
 *
 * Cómo funciona (en dos mitades):
 * 1. Este manejador guarda la posición del puntero, relativa a la tarjeta, en las variables CSS `--mx` y `--my`.
 * 2. El CSS de cada tarjeta (`::after` o un `<span>` de luz) pinta un `radial-gradient` centrado en
 *    `var(--mx) var(--my)` y solo lo muestra con `:hover`.
 *
 * Se pone UNA vez en el contenedor raíz (portada y `MarcoPublico`): el evento sube desde la tarjeta y aquí buscamos,
 * con `closest`, la tarjeta más cercana de esta lista. Así no hace falta un manejador por tarjeta.
 *
 * REGLA: toda tarjeta nueva con linterna se añade a `TARJETAS_CON_LINTERNA`. Si solo tiene el CSS, la luz se queda
 * quieta en el centro (pasó con las listas de la documentación hasta el 17/12). Los dibujos SVG (esquema de la
 * portada y órbita de servicios) usan su propia versión, porque dentro de un SVG las coordenadas son otras.
 */
export const TARJETAS_CON_LINTERNA = [
  ".sitio-pasos li", // «Cómo funciona»
  ".sitio-rejilla li", // «Qué puedes hacer»
  ".sitio-hoja-col", // hoja de ruta
  ".sitio-esquema-enlace a", // enlace bajo el esquema del héroe
  ".sitio-principios", // placa de «Principios» (17/12)
  ".sitio-lista-paginas li", // listas de documentación y tutoriales
  ".esq2-nodo", // esquema de protección (doc de seguridad)
  ".a11y-panel", // panel del botón flotante de accesibilidad (17/12)
].join(", ");

export function seguirLinterna(e: React.PointerEvent<HTMLElement>) {
  const tarjeta = (e.target as Element).closest<HTMLElement>(TARJETAS_CON_LINTERNA);
  if (!tarjeta) return;
  const r = tarjeta.getBoundingClientRect();
  tarjeta.style.setProperty("--mx", `${e.clientX - r.left}px`);
  tarjeta.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/**
 * Versión para dibujos SVG: mueve el centro de un degradado radial (`<radialGradient gradientUnits="userSpaceOnUse">`)
 * a la posición del ratón, pasada a coordenadas del propio SVG con `getScreenCTM().inverse()`. Las cajas que lo
 * usan llevan un rectángulo `.destello` encima, visible solo con `:hover` (CSS).
 */
export function moverDestelloSvg(e: React.PointerEvent<SVGSVGElement>, idDegradado: string) {
  const svg = e.currentTarget;
  // El id no debe llevar «:» (los de `useId()` sí: quitarlos antes con `.replace(/:/g, "")`).
  const g = svg.querySelector(`#${idDegradado}`);
  const m = svg.getScreenCTM();
  if (!g || !m) return;
  const punto = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  g.setAttribute("cx", String(punto.x));
  g.setAttribute("cy", String(punto.y));
}

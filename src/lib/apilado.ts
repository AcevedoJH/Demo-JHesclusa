/**
 * Calculations for the home page's two scroll effects on mobile: "Roadmap" with the section pinned and
 * "What it includes" as a stack of cards. Only the maths lives here (no React or DOM), so it can be tested:
 * the hooks of `componentes/sitio/EfectosScroll.tsx` use it and take care of measuring and painting.
 *
 * Common idea: the section stays fixed (sticky) inside a "track" taller than the screen. How much of that track has been
 * travelled, measured in SCREENS (`s`), decides the state of the cards; on reaching the end of the track the
 * section is released and the page continues. Everything depends only on `s`, so scrolling up does exactly the reverse.
 */

/** Clamps `x` to the interval [a, b]. */
export const lim = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);

/** Roadmap timings, in scroll screens. */
export const HOJA = {
  /** Minimum pause of each card, before counting its points. */
  BASE: 0.22,
  /** What is added to the pause for each point on the card (they appear one by one). */
  POR_PUNTO: 0.17,
  /** Pause with the card already complete, before it starts to move away. */
  ESPERA: 0.35,
  /** How long a card takes to move away and the next one to rise. */
  MOVER: 0.45,
} as const;

/** Timings and measures of the "What it includes" stack. */
export const PILA = {
  /** Scroll screens each card takes to arrive from below. */
  ENTRA: 0.55,
  /** Screens of pause after a card settles. */
  ESPERA: 0.3,
  /** Pixels each previous card moves up when another settles on top (to show the edge of the stack). */
  PASO: 7,
} as const;

/** Duration of the pause of a roadmap card with `n` points (reading + final wait). */
export const pausaHoja = (n: number) => HOJA.BASE + n * HOJA.POR_PUNTO + HOJA.ESPERA;

/**
 * Roadmap timeline. `ini[i]` is when the pause of card `i` starts; `total` is the full travel
 * of the track. After each card (except the last) there is a movement stretch.
 */
export function lineaTiempoHoja(puntos: number[]): { ini: number[]; total: number } {
  const ini: number[] = [];
  let t = 0;
  puntos.forEach((n, i) => {
    ini.push(t);
    t += pausaHoja(n) + (i < puntos.length - 1 ? HOJA.MOVER : 0);
  });
  return { ini, total: t };
}

/**
 * From "screens travelled" to "continuous card" `p` (0 … N-1; the decimal part is the movement towards the next) and
 * `lee`, the reading fraction (0 … 1) of the card in pause: it is what uncovers its points.
 */
export function posicionHoja(
  s: number,
  puntos: number[],
  ini: number[],
): { p: number; lee: number } {
  const n = puntos.length;
  for (let i = 0; i < n; i++) {
    const dw = pausaHoja(puntos[i]);
    const a = ini[i];
    if (s <= a + dw) return { p: i, lee: lim((s - a) / (dw - HOJA.ESPERA)) };
    if (i < n - 1 && s <= a + dw + HOJA.MOVER) return { p: i + (s - a - dw) / HOJA.MOVER, lee: 1 };
  }
  return { p: n - 1, lee: 1 };
}

/** How visible (0 … 1) point `j` of a card of `n` points is, with `avance` (0 … 1) of reading. */
export const avancePunto = (avance: number, n: number, j: number) => lim(avance * (n + 0.4) - j);

/** Total travel of the stack's track, in screens. */
export const totalPila = (n: number) =>
  PILA.ESPERA + Math.max(n - 1, 0) * (PILA.ENTRA + PILA.ESPERA);

/**
 * Cards already settled in the stack (0 … N-1) for `s` screens travelled. The first is already settled on arrival; each
 * of the others takes `ENTRA` to arrive and `ESPERA` to let you look at it. The decimal part is the one arriving.
 */
export function posicionPila(s: number, n: number): number {
  const seg = PILA.ENTRA + PILA.ESPERA;
  const x = s - PILA.ESPERA;
  if (x <= 0) return 0;
  if (x >= (n - 1) * seg) return n - 1;
  return Math.min(Math.floor(x / seg) + lim((x % seg) / PILA.ENTRA), n - 1);
}

/** Rotation of card `i` of the stack, in degrees: from 1.8° to 3.8°, with alternating sign (the first, to the left). */
export const anguloPila = (i: number) => (i % 2 ? 1 : -1) * (1.8 + (((i * 53) % 10) / 10) * 2);

/** Small horizontal offset of card `i`, in px (from 0 to 9, alternating sign) so its corners peek out. */
export const desvioPila = (i: number) => (i % 2 ? 1 : -1) * ((i * 37) % 10);

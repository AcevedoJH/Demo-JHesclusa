/**
 * Cuentas de los dos efectos de scroll de la portada en móvil (doc 35): «Hoja de ruta» con la sección fijada y
 * «Qué incluye» como pila de tarjetas. Aquí vive SOLO la matemática (sin React ni DOM), para poder probarla:
 * los hooks de `componentes/sitio/EfectosScroll.tsx` la usan y se ocupan de medir y pintar.
 *
 * Idea común: la sección se queda fija (sticky) dentro de una «pista» más alta que la pantalla. Cuánto se ha
 * recorrido esa pista, medido en PANTALLAS (`s`), decide el estado de las tarjetas; al llegar al final de la pista la
 * sección se suelta y la página sigue. Todo depende solo de `s`, así que al subir ocurre exactamente lo inverso.
 */

/** Limita `x` al intervalo [a, b]. */
export const lim = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);

/** Tiempos de la hoja de ruta, en pantallas de scroll. */
export const HOJA = {
  /** Pausa mínima de cada tarjeta, antes de contar sus puntos. */
  BASE: 0.22,
  /** Lo que se añade a la pausa por cada punto de la tarjeta (aparecen uno a uno). */
  POR_PUNTO: 0.17,
  /** Pausa con la tarjeta ya completa, antes de que empiece a alejarse. */
  ESPERA: 0.35,
  /** Lo que tarda en alejarse una tarjeta y subir la siguiente. */
  MOVER: 0.45,
} as const;

/** Tiempos y medidas de la pila de «Qué incluye». */
export const PILA = {
  /** Pantallas de scroll que tarda cada tarjeta en llegar desde abajo. */
  ENTRA: 0.55,
  /** Pantallas de pausa tras posarse una tarjeta. */
  ESPERA: 0.3,
  /** Píxeles que sube cada tarjeta anterior al posarse otra encima (para ver el borde de la pila). */
  PASO: 7,
} as const;

/** Duración de la pausa de una tarjeta de la hoja de ruta con `n` puntos (lectura + espera final). */
export const pausaHoja = (n: number) => HOJA.BASE + n * HOJA.POR_PUNTO + HOJA.ESPERA;

/**
 * Línea de tiempo de la hoja de ruta. `ini[i]` es cuándo empieza la pausa de la tarjeta `i`; `total` es el recorrido
 * completo de la pista. Tras cada tarjeta (menos la última) hay un tramo de movimiento.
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
 * De «pantallas recorridas» a «tarjeta continua» `p` (0 … N-1; la parte decimal es el movimiento hacia la siguiente) y
 * `lee`, la fracción de lectura (0 … 1) de la tarjeta que está en pausa: es lo que va destapando sus puntos.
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

/** Cuánto está visible (0 … 1) el punto `j` de una tarjeta de `n` puntos, con `avance` (0 … 1) de lectura. */
export const avancePunto = (avance: number, n: number, j: number) => lim(avance * (n + 0.4) - j);

/** Recorrido total de la pista de la pila, en pantallas. */
export const totalPila = (n: number) =>
  PILA.ESPERA + Math.max(n - 1, 0) * (PILA.ENTRA + PILA.ESPERA);

/**
 * Tarjetas ya posadas en la pila (0 … N-1) para `s` pantallas recorridas. La primera ya está posada al llegar; cada
 * una de las demás tarda `ENTRA` en llegar y `ESPERA` en dejarte mirarla. La parte decimal es la que va llegando.
 */
export function posicionPila(s: number, n: number): number {
  const seg = PILA.ENTRA + PILA.ESPERA;
  const x = s - PILA.ESPERA;
  if (x <= 0) return 0;
  if (x >= (n - 1) * seg) return n - 1;
  return Math.min(Math.floor(x / seg) + lim((x % seg) / PILA.ENTRA), n - 1);
}

/** Giro de la tarjeta `i` de la pila, en grados: de 1,8° a 3,8°, con el signo alternado (la primera, a la izquierda). */
export const anguloPila = (i: number) => (i % 2 ? 1 : -1) * (1.8 + (((i * 53) % 10) / 10) * 2);

/** Pequeño desvío horizontal de la tarjeta `i`, en px (de 0 a 9, signo alternado) para que asomen sus esquinas. */
export const desvioPila = (i: number) => (i % 2 ? 1 : -1) * ((i * 37) % 10);

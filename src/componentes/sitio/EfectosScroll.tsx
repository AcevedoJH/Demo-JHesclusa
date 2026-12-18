"use client";

/**
 * Home-page scroll effects ON MOBILE ONLY (≤ 800 px) and without "less motion":
 *
 *  - `useHojaFijada`: "Roadmap". The section stays pinned and scrolling advances the cards one by one, like a
 *    chain tied to the line: the current one at the front (its points appear, with a pause at the end), those that pass
 *    move away in a tunnel and those below rise. On reaching the last one, the page continues.
 *  - `usePilaTarjetas`: "What it includes". The section is pinned and the cards arrive one by one from below, tilted, and
 *    settle on top of each other forming a stack.
 *
 * How the work is shared (like the rest of the home page's decorations):
 *  - The JSX (Portada.tsx) ALWAYS brings the `pista` > `escena` wrappers (on desktop they do nothing: `display:
 *    contents`). Here no node is moved or created; React stays the owner of the DOM.
 *  - These hooks only set classes and inline styles (each card's position) on each scroll, and undo
 *    everything on leaving mobile, enabling "less motion" or unmounting.
 *  - The calculations (timeline, which card is due, angles…) are in `lib/apilado.ts`, which is tested.
 *
 * Accessibility RULE: nothing is hidden from the screen reader (it is only moved and faded). The web's "less motion"
 * option (`data-motion="reduce"`) and the system's unmount the effect: the home page stays as
 * on desktop, everything in view.
 */
import { useEffect, type RefObject } from "react";
import {
  anguloPila,
  avancePunto,
  desvioPila,
  lim,
  lineaTiempoHoja,
  PILA,
  posicionHoja,
  posicionPila,
  totalPila,
} from "@/lib/apilado";

const MOVIL = "(max-width: 800px)";
const SIN_MOVIMIENTO = "(prefers-reduced-motion: reduce)";

/** Spacing between roadmap chain cards (px) and the front card's place (px). */
const HUECO = 22;
const SITIO = 64;

/** Height taken by the site's fixed header (0 if not fixed): the scene is pinned right below. */
function alturaCabecera(): number {
  const cab = document.querySelector<HTMLElement>(".sitio-cabecera");
  if (!cab) return 0;
  const c = getComputedStyle(cab);
  return c.position === "sticky" || c.position === "fixed"
    ? (parseFloat(c.top) || 0) + cab.offsetHeight
    : 0;
}

/** Sum of what the children of `padre` take (height + margins) except `salvo`. */
function altoDeLosDemas(padre: HTMLElement, salvo: Element): number {
  return Array.from(padre.children)
    .filter((e) => e !== salvo)
    .reduce((t, e) => {
      const c = getComputedStyle(e);
      return (
        t + e.getBoundingClientRect().height + parseFloat(c.marginTop) + parseFloat(c.marginBottom)
      );
    }, 0);
}

/**
 * Mounts the effect only while there is mobile and motion; unmounts it if that stops. Returns the cleanup.
 * (Without `matchMedia`, as in jsdom tests, it does nothing.)
 */
function mientrasHayMovimientoMovil(montar: () => () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const movil = window.matchMedia(MOVIL);
  const quieto = window.matchMedia(SIN_MOVIMIENTO);
  let desmontar: (() => void) | null = null;
  const revisar = () => {
    const activo =
      movil.matches && !quieto.matches && document.documentElement.dataset.motion !== "reduce";
    if (activo && !desmontar) desmontar = montar();
    else if (!activo && desmontar) {
      desmontar();
      desmontar = null;
    }
  };
  movil.addEventListener?.("change", revisar);
  quieto.addEventListener?.("change", revisar);
  const observador = new MutationObserver(revisar); // the web's "less motion": <html data-motion>
  observador.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-motion"],
  });
  revisar();
  return () => {
    movil.removeEventListener?.("change", revisar);
    quieto.removeEventListener?.("change", revisar);
    observador.disconnect();
    desmontar?.();
  };
}

/**
 * Runs the calculation in `rAF` (at most one per frame) and hooks it to scroll and resize.
 *
 * CAREFUL on a real phone: on scrolling, the browser's address bar hides (going down) and comes back
 * out (going up), and each time `innerHeight` changes by a few tens of pixels and `resize` fires. If on each of those
 * events it were measured again, the tracks' height (which is "several screens", so it changes by hundreds of pixels)
 * would move under the feet of whoever scrolls and the page would jump (in production it took the visitor suddenly to
 * the middle of the roadmap on scrolling up from the end). That is why a resize that only changes the height by less than 25 %
 * and does not change the width is IGNORED: the track keeps the measure it was mounted with. Screen rotation, a real
 * size change or font loading do measure again.
 */
function enganchar(medir: () => void, calcular: () => void): () => void {
  let pendiente = false;
  const pedir = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      calcular();
    });
  };
  let anchoMedido = window.innerWidth;
  let altoMedido = window.innerHeight;
  const remedir = () => {
    anchoMedido = window.innerWidth;
    altoMedido = window.innerHeight;
    medir();
    pedir();
  };
  const redimensionar = () => {
    const soloBarra =
      window.innerWidth === anchoMedido &&
      Math.abs(window.innerHeight - altoMedido) < altoMedido * 0.25;
    if (!soloBarra) remedir();
  };
  window.addEventListener("scroll", pedir, { passive: true });
  window.addEventListener("resize", redimensionar);
  // Web fonts change the texts' height: it is measured again when they are ready.
  void document.fonts?.ready.then(remedir);
  calcular();
  return () => {
    window.removeEventListener("scroll", pedir);
    window.removeEventListener("resize", redimensionar);
  };
}

/**
 * "Forward only" progress: the animation plays on SCROLLING DOWN and is not undone on SCROLLING UP.
 *
 * - Going down, the progress is that of the scroll position (as always).
 * - Going up a little, the scene stays frozen at the furthest it reached (unwrapping nothing and spending no
 *   calculation on each frame).
 * - If one scrolls up more than `UMBRAL_SUBIDA` px in a row with the scene pinned, it RESETS: the scroll jumps to the start
 *   of the track (the scene is pinned, so nothing moves place on screen; only the cards return to their
 *   initial state) and the visitor keeps scrolling up normally. On scrolling down again, the animation starts from scratch.
 * - If it leaves through the top of the track, it is also reset.
 *
 * `origen` is the track's `top` on screen when progress is 0; `total`, how many screens it lasts.
 */
const UMBRAL_SUBIDA = 80;

function crearAvance(pista: HTMLElement) {
  let maximo = 0;
  let ultimaY = window.scrollY;
  let subida = 0;
  return {
    /** Returns the progress (in screens) to paint now. */
    leer(origen: number, vh: number, total: number): number {
      const y = window.scrollY;
      const dy = y - ultimaY;
      ultimaY = y;
      if (dy < 0) subida -= dy;
      else if (dy > 0) subida = 0;
      const top = pista.getBoundingClientRect().top;
      const bruto = (origen - top) / vh;
      if (bruto <= 0) {
        maximo = 0; // out through the top: reset
        subida = 0;
      } else if (subida > UMBRAL_SUBIDA && maximo > 0 && bruto <= total + 0.001) {
        // Pinned and going up: back to the start of the track (same image on screen, cards reset).
        maximo = 0;
        subida = 0;
        window.scrollTo({ top: y + (top - origen), behavior: "instant" });
      } else {
        maximo = Math.max(maximo, lim(bruto, 0, total));
      }
      return maximo;
    },
  };
}

/* ------------------------------------------------------------------------------------------------------------- */
/* Roadmap */
/* ------------------------------------------------------------------------------------------------------------- */

function montarHoja(sec: HTMLElement): () => void {
  const pista = sec.querySelector<HTMLElement>(".hoja-pista");
  const escena = sec.querySelector<HTMLElement>(".hoja-escena");
  const marco = sec.querySelector<HTMLElement>(".sitio-linea-marco");
  const soga = sec.querySelector<HTMLElement>(".hoja-soga");
  const linea = sec.querySelector<HTMLElement>(".sitio-linea");
  if (!pista || !escena || !marco || !soga || !linea) return () => {};
  const fases = Array.from(linea.querySelectorAll<HTMLElement>(":scope > .fase"));
  const N = fases.length;
  if (N === 0) return () => {};
  const puntos = fases.map((f) =>
    Array.from(f.querySelectorAll<HTMLElement>(".sitio-hoja-col li")),
  );
  const cuenta = puntos.map((l) => l.length);
  sec.classList.add("hoja-fijada");

  let arriba = 0;
  let vh = window.innerHeight; // screen height it was measured with (it does not move with the browser bar)
  let areaH = 0;
  let hNat: number[] = []; // height of each card with all its points
  let cNat: number[] = []; // height with the points closed (state and title only)
  let pNat: number[][] = []; // natural height of each point
  let k: number[] = []; // reduction so a tall card fits in the area
  let ini: number[] = [];
  let total = 0;

  const quitarEstiloPuntos = () =>
    puntos.forEach((ls) =>
      ls.forEach((li) => {
        li.style.height = "";
        li.style.margin = "";
        li.style.opacity = "";
        li.style.transform = "";
      }),
    );

  const medir = () => {
    arriba = alturaCabecera();
    vh = window.innerHeight;
    const alto = vh - arriba;
    pista.style.setProperty("--hoja-top", `${arriba}px`);
    pista.style.setProperty("--hoja-alto", `${alto}px`);
    // The cards' area takes what is left of the scene under the title and the introduction.
    areaH = Math.max(alto - altoDeLosDemas(escena, marco) - 8, 200);
    marco.style.height = `${areaH}px`;
    quitarEstiloPuntos();
    hNat = fases.map((f) => f.offsetHeight);
    pNat = puntos.map((ls) => ls.map((li) => li.offsetHeight));
    puntos.forEach((ls) =>
      ls.forEach((li) => {
        li.style.height = "0px";
        li.style.margin = "0";
      }),
    );
    cNat = fases.map((f) => f.offsetHeight);
    quitarEstiloPuntos();
    k = hNat.map((h) => Math.min(1, (areaH - SITIO - 6) / h)); // a card taller than the area is scaled down
    ultimo = -1;
    const t = lineaTiempoHoja(cuenta);
    ini = t.ini;
    total = t.total;
    // The last card ends with a gap below: it is trimmed so the section ends at its bottom.
    const hueco = Math.max(0, areaH - SITIO - hNat[N - 1] * k[N - 1] - 16);
    escena.style.marginBottom = `${-hueco}px`;
    pista.style.height = `${alto - hueco + total * vh}px`;
  };

  const avance = crearAvance(pista);
  let ultimo = -1; // last progress painted (-1 = forces painting, e.g. after measuring again)
  const calcular = () => {
    const s = avance.leer(arriba, vh, total);
    if (s === ultimo) return; // frozen (going up) or unchanged: nothing is touched
    ultimo = s;
    const { p, lee } = posicionHoja(s, cuenta, ini);
    // 1) Each card's points and its real height now (closed + what is already revealed).
    const hAct = fases.map((_, i) => {
      const ls = puntos[i];
      const d = p - i;
      const avance = d < 0 ? 0 : d > 0.0001 ? 1 : lee;
      let w = 0;
      let wv = 0;
      ls.forEach((li, j) => {
        const r = avancePunto(avance, ls.length, j);
        li.style.height = `${(pNat[i][j] * r).toFixed(1)}px`;
        li.style.margin = `${(6 * r).toFixed(1)}px 0`;
        li.style.opacity = r.toFixed(3);
        li.style.transform = `translateY(${((1 - r) * 10).toFixed(1)}px)`;
        w += pNat[i][j] + 6;
        wv += (pNat[i][j] + 6) * r;
      });
      return (cNat[i] + (hNat[i] - cNat[i]) * (w ? wv / w : 1)) * k[i];
    });
    // 2) The chain: from the front card (i0) downwards, each following the previous one; between two
    //    whole positions of `p` it is interpolated (those below rise and the front one leaves).
    const i0 = Math.min(Math.floor(p + 1e-6), N - 1);
    const f0 = p - i0;
    const ypos = (i: number, j: number) => {
      let y = SITIO;
      for (let m = i; m < j; m++) y += (m === i && i === i0 ? hAct[m] : cNat[m] * k[m]) + HUECO;
      return y;
    };
    let fondo = 0;
    fases.forEach((f, i) => {
      const d = p - i;
      let y: number;
      let escala = k[i];
      let o = 1;
      let b = 0;
      if (i >= i0) {
        // at the front or waiting below
        if (i === i0) {
          y = SITIO - 26 * f0;
          escala = k[i] * Math.pow(0.8, f0);
          o = Math.max(1 - f0 * 0.33, 0);
          b = Math.min(f0, 3) * 1.1;
        } else {
          const ya = ypos(i0, i);
          const yb = ypos(Math.min(i0 + 1, N - 1), i);
          y = ya + (yb - ya) * f0;
        }
      } else {
        // already passed: it moves away in a tunnel towards its node, which is on the line
        escala = k[i] * Math.pow(0.8, d);
        y = SITIO - 26 * d;
        o = Math.max(1 - d * 0.33, 0);
        b = Math.min(d, 3) * 1.1;
      }
      // Opaque background from when it is about to arrive (d = -0.5) until its text has just left (d = 0).
      const q = d < 0 ? lim((d + 0.9) / 0.4) : lim(1 - d / 0.6);
      f.style.setProperty("--hoja-fondo", `${(82 + 18 * q).toFixed(1)}%`);
      f.style.transform = `translateY(${y.toFixed(1)}px) scale(${escala.toFixed(3)})`;
      f.style.opacity = o.toFixed(3);
      f.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : "";
      f.style.visibility = o <= 0.01 || y > areaH ? "hidden" : "visible";
      f.style.zIndex = String(i + 1);
      // The line reaches the bottom of the lowest card seen.
      if (o > 0.01 && y < areaH)
        fondo = Math.max(fondo, y + 34 * escala + (hAct[i] / k[i] - 34) * escala);
    });
    soga.style.height = `${Math.min(fondo, areaH)}px`;
  };

  medir();
  const soltar = enganchar(medir, calcular);
  return () => {
    soltar();
    sec.classList.remove("hoja-fijada");
    marco.style.height = "";
    escena.style.marginBottom = "";
    pista.style.cssText = "";
    soga.style.height = "";
    fases.forEach((f) => {
      f.style.cssText = "";
      f.classList.add("visible"); // in case `useRevelar` left it pending: on undoing, it must not stay hidden
    });
    quitarEstiloPuntos();
  };
}

/** Roadmap pinned on mobile. `idioma` only mounts it again when the text changes (the heights change). */
export function useHojaFijada(seccion: RefObject<HTMLElement | null>, idioma: string) {
  useEffect(() => {
    const sec = seccion.current;
    if (!sec) return;
    return mientrasHayMovimientoMovil(() => montarHoja(sec));
  }, [seccion, idioma]);
}

/* ------------------------------------------------------------------------------------------------------------- */
/* "What it includes" stack */
/* ------------------------------------------------------------------------------------------------------------- */

function montarPila(sec: HTMLElement): () => void {
  const pista = sec.querySelector<HTMLElement>(".pila-pista");
  const escena = sec.querySelector<HTMLElement>(".pila-escena");
  const lista = sec.querySelector<HTMLElement>(".sitio-rejilla");
  if (!pista || !escena || !lista) return () => {};
  const tarjetas = Array.from(lista.querySelectorAll<HTMLElement>(":scope > li"));
  const N = tarjetas.length;
  if (N === 0) return () => {};
  sec.classList.add("pila-fijada");

  let arriba = 0;
  let topSticky = 0;
  let vh = window.innerHeight; // screen height it was measured with (see `enganchar`)
  let A = 0;
  const total = totalPila(N);

  const medir = () => {
    arriba = alturaCabecera();
    vh = window.innerHeight;
    const alto = vh - arriba;
    sec.classList.remove("pila-fijada"); // measure in normal flow
    const mayor = Math.max(...tarjetas.map((t) => t.offsetHeight));
    sec.classList.add("pila-fijada");
    const sup = PILA.PASO * (N - 1) + 18; // room for the cards that rise
    A = mayor + sup + 30;
    lista.style.setProperty("--pila-alto", `${A}px`);
    lista.style.setProperty("--pila-sup", `${sup}px`);
    const cabeza = altoDeLosDemas(escena, lista); // wave + title
    const hEsc = cabeza + A;
    // The STACK is centred (not the set with title and wave): its visual centre sits at the centre of the usable area.
    const centroPila = (sup - PILA.PASO * (N - 1) + sup + mayor) / 2;
    topSticky = arriba + Math.max(0, alto / 2 - cabeza - centroPila);
    pista.style.setProperty("--pila-top", `${topSticky}px`);
    ultimo = -1;
    pista.style.height = `${hEsc + total * vh}px`;
  };

  const avance = crearAvance(pista);
  let ultimo = -1;
  const calcular = () => {
    const s = avance.leer(topSticky, vh, total);
    if (s === ultimo) return;
    ultimo = s;
    const p = posicionPila(s, N);
    tarjetas.forEach((t, i) => {
      const d = p - i;
      const signo = i % 2 ? 1 : -1;
      let x = desvioPila(i);
      let y = 0;
      let giro = anguloPila(i);
      let brillo = 1;
      let escala = 1;
      if (d < 0) {
        // arrives from below, turning to its angle
        const u = Math.min(-d, 1);
        y = (A + 40) * Math.pow(u, 1.15);
        giro += signo * 9 * u;
        x += signo * 36 * u;
      } else {
        // settled: the previous ones rise a little and darken slightly, so the stack's edge is seen
        y = -PILA.PASO * d;
        brillo = 1 - 0.035 * Math.min(d, 5);
        escala = 1 - 0.006 * Math.min(d, 5);
      }
      t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${giro.toFixed(2)}deg) scale(${escala.toFixed(3)})`;
      t.style.opacity = "1";
      t.style.filter = brillo < 0.999 ? `brightness(${brillo.toFixed(3)})` : "";
      t.style.zIndex = String(i + 1);
      t.style.visibility = d <= -1 ? "hidden" : "visible";
    });
  };

  medir();
  const soltar = enganchar(medir, calcular);
  return () => {
    soltar();
    sec.classList.remove("pila-fijada");
    pista.style.cssText = "";
    lista.style.cssText = "";
    tarjetas.forEach((t) => {
      t.style.cssText = "";
      t.classList.add("visible"); // in case `useRevelar` left it pending: on undoing, it must not stay hidden
    });
  };
}

/** Stack of "What it includes" cards on mobile. `idioma` mounts it again when the text changes. */
export function usePilaTarjetas(seccion: RefObject<HTMLElement | null>, idioma: string) {
  useEffect(() => {
    const sec = seccion.current;
    if (!sec) return;
    return mientrasHayMovimientoMovil(() => montarPila(sec));
  }, [seccion, idioma]);
}

/* ------------------------------------------------------------------------------------------------------------- */
/* Back to the same point */
/* ------------------------------------------------------------------------------------------------------------- */

const CLAVE_POSICION = "jah-scroll-portada";

/**
 * If someone stops at a "What it includes" card, presses "More information" and goes back, it must reappear at
 * THAT point of the animation (not at the start of the home page).
 *
 * Normally the browser / Next's router already does this on restoring the scroll (verified in Chrome, with both
 * internal navigation and full load). But the effects' tracks above are VERY long and their height is set
 * by JavaScript on mounting: a browser that restores the scroll before that (Safari, Firefox in some cases) would
 * clip it to the end of the page, which is then shorter. That is why, in addition, the position is remembered and, only on
 * reload or going back through the history, it is reapplied during the first seconds if the browser fell short and the
 * user has not yet touched anything. It does nothing on desktop (no long tracks) nor in tests (jsdom).
 */
export function useRecordarPosicion() {
  useEffect(() => {
    if (typeof window.matchMedia !== "function" || !window.matchMedia(MOVIL).matches) return;
    let guardado = 0;
    try {
      guardado = Number(sessionStorage.getItem(CLAVE_POSICION)) || 0;
    } catch {
      return; // no storage (strict private mode): the browser is trusted
    }
    let pendiente = false;
    const guardar = () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => {
        pendiente = false;
        guardado = Math.round(window.scrollY);
        try {
          sessionStorage.setItem(CLAVE_POSICION, String(guardado));
        } catch {
          /* no storage: nothing to do */
        }
      });
    };
    let tocado = false;
    const marcarTocado = () => {
      tocado = true;
    };
    const entrada = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    const vuelve = entrada?.type === "back_forward" || entrada?.type === "reload";
    const plazos: number[] = [];
    if (vuelve && guardado > 0) {
      for (const ms of [0, 300, 800, 1600, 2800]) {
        plazos.push(
          window.setTimeout(() => {
            if (tocado || Math.abs(window.scrollY - guardado) < 40) return;
            const maximo = document.documentElement.scrollHeight - window.innerHeight;
            if (maximo >= guardado - 1) window.scrollTo({ top: guardado, behavior: "instant" });
          }, ms),
        );
      }
    }
    // On going back/reloading, remembering starts once the restore attempt has passed (otherwise what was
    // stored would be overwritten with the browser's clipped value).
    const empezar = window.setTimeout(
      () => window.addEventListener("scroll", guardar, { passive: true }),
      3000,
    );
    for (const e of ["wheel", "touchstart", "pointerdown", "keydown"])
      window.addEventListener(e, marcarTocado, { passive: true });
    return () => {
      plazos.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(empezar);
      window.removeEventListener("scroll", guardar);
      for (const e of ["wheel", "touchstart", "pointerdown", "keydown"])
        window.removeEventListener(e, marcarTocado);
    };
  }, []);
}

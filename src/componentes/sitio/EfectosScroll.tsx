"use client";

/**
 * Efectos de scroll de la portada SOLO EN MÓVIL (≤ 800 px) y sin «menos movimiento» (doc 35, 17/12):
 *
 *  - `useHojaFijada`: «Hoja de ruta». La sección se queda fija y el scroll avanza las tarjetas una a una, como una
 *    cadena atada a la línea: la actual al frente (sus puntos van apareciendo, con una pausa al terminar), las que pasan
 *    se alejan en túnel y las de abajo suben. Al llegar la última, la página sigue.
 *  - `usePilaTarjetas`: «Qué incluye». La sección se fija y las tarjetas llegan una a una desde abajo, torcidas, y se
 *    posan unas sobre otras formando una pila.
 *
 * Cómo se reparten el trabajo (como el resto de adornos de la portada):
 *  - El JSX (Portada.tsx) trae SIEMPRE las envolturas `pista` > `escena` (en escritorio no hacen nada: `display:
 *    contents`). Aquí no se mueve ni se crea ningún nodo; React sigue siendo dueño del DOM.
 *  - Estos hooks solo ponen clases y estilos en línea (la posición de cada tarjeta) en cada scroll, y lo deshacen
 *    todo al salir de móvil, al activar «menos movimiento» o al desmontar.
 *  - Las cuentas (línea de tiempo, qué tarjeta toca, ángulos…) están en `lib/apilado.ts`, que sí se prueba.
 *
 * REGLA de accesibilidad: no se oculta nada al lector de pantalla (solo se mueve y se desvanece). La opción
 * «menos movimiento» de la web (`data-motion="reduce"`) y la del sistema desmontan el efecto: la portada queda como
 * en escritorio, todo a la vista.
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

/** Separación entre tarjetas de la cadena de la hoja de ruta (px) y sitio de la tarjeta al frente (px). */
const HUECO = 22;
const SITIO = 64;

/** Alto que ocupa la cabecera fija del sitio (0 si no es fija): la escena se fija justo debajo. */
function alturaCabecera(): number {
  const cab = document.querySelector<HTMLElement>(".sitio-cabecera");
  if (!cab) return 0;
  const c = getComputedStyle(cab);
  return c.position === "sticky" || c.position === "fixed"
    ? (parseFloat(c.top) || 0) + cab.offsetHeight
    : 0;
}

/** Suma de lo que ocupan (alto + márgenes) los hijos de `padre` salvo `salvo`. */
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
 * Monta el efecto solo mientras haya móvil y movimiento; lo desmonta si deja de haberlo. Devuelve la limpieza.
 * (Sin `matchMedia`, como en las pruebas con jsdom, no hace nada.)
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
  const observador = new MutationObserver(revisar); // «menos movimiento» de la web: <html data-motion>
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
 * Pone en línea `rAF` el cálculo (como mucho uno por fotograma) y lo engancha a scroll y resize.
 *
 * OJO con el móvil real: al hacer scroll, la barra de direcciones del navegador se esconde (al bajar) y vuelve a
 * salir (al subir), y cada vez cambia `innerHeight` unas decenas de píxeles y salta `resize`. Si en cada uno de esos
 * avisos se volviera a medir, el alto de las pistas (que es «varias pantallas», así que cambia centenares de píxeles)
 * se movería bajo los pies de quien hace scroll y la página saltaría (en producción llevaba al visitante de golpe a
 * mitad de la hoja de ruta al subir desde el final). Por eso un resize que solo cambia el alto en menos de un 25 %
 * y no cambia el ancho se IGNORA: la pista conserva la medida con la que se montó. Giro de pantalla, cambio de
 * tamaño real o carga de fuentes sí vuelven a medir.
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
  // Las fuentes web cambian el alto de los textos: se vuelve a medir cuando están listas.
  void document.fonts?.ready.then(remedir);
  calcular();
  return () => {
    window.removeEventListener("scroll", pedir);
    window.removeEventListener("resize", redimensionar);
  };
}

/**
 * Progreso «solo hacia delante» (18/12): la animación se reproduce al BAJAR y no se deshace al SUBIR.
 *
 * - Al bajar, el progreso es el de la posición del scroll (como siempre).
 * - Al subir un poco, la escena se queda congelada en lo más lejos que llegó (sin desenvolver nada y sin gastar
 *   cálculo en cada fotograma).
 * - Si se sube más de `UMBRAL_SUBIDA` px seguidos estando la escena fijada, se REINICIA: el scroll salta al principio
 *   de la pista (la escena está fijada, así que en pantalla no se mueve nada de sitio; solo vuelven las tarjetas a su
 *   estado inicial) y el visitante sigue subiendo con normalidad. Al volver a bajar, la animación empieza de cero.
 * - Si se sale por arriba de la pista, también queda reiniciada.
 *
 * `origen` es el `top` de la pista en pantalla cuando el progreso vale 0; `total`, cuántas pantallas dura.
 */
const UMBRAL_SUBIDA = 80;

function crearAvance(pista: HTMLElement) {
  let maximo = 0;
  let ultimaY = window.scrollY;
  let subida = 0;
  return {
    /** Devuelve el progreso (en pantallas) que toca pintar ahora. */
    leer(origen: number, vh: number, total: number): number {
      const y = window.scrollY;
      const dy = y - ultimaY;
      ultimaY = y;
      if (dy < 0) subida -= dy;
      else if (dy > 0) subida = 0;
      const top = pista.getBoundingClientRect().top;
      const bruto = (origen - top) / vh;
      if (bruto <= 0) {
        maximo = 0; // fuera por arriba: reiniciada
        subida = 0;
      } else if (subida > UMBRAL_SUBIDA && maximo > 0 && bruto <= total + 0.001) {
        // Fijada y subiendo: se vuelve al principio de la pista (misma imagen en pantalla, tarjetas reiniciadas).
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
/* Hoja de ruta                                                                                                  */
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
  let vh = window.innerHeight; // alto de pantalla con el que se midió (no se mueve con la barra del navegador)
  let areaH = 0;
  let hNat: number[] = []; // alto de cada tarjeta con todos sus puntos
  let cNat: number[] = []; // alto con los puntos cerrados (solo estado y título)
  let pNat: number[][] = []; // alto natural de cada punto
  let k: number[] = []; // reducción para que una tarjeta alta quepa en el área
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
    // El área de las tarjetas ocupa lo que queda de la escena bajo el título y la introducción.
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
    k = hNat.map((h) => Math.min(1, (areaH - SITIO - 6) / h)); // una tarjeta más alta que el área se reduce
    ultimo = -1;
    const t = lineaTiempoHoja(cuenta);
    ini = t.ini;
    total = t.total;
    // La última tarjeta acaba con hueco debajo: se recorta para que la sección termine en su fondo.
    const hueco = Math.max(0, areaH - SITIO - hNat[N - 1] * k[N - 1] - 16);
    escena.style.marginBottom = `${-hueco}px`;
    pista.style.height = `${alto - hueco + total * vh}px`;
  };

  const avance = crearAvance(pista);
  let ultimo = -1; // último progreso pintado (-1 = obliga a pintar, p. ej. tras volver a medir)
  const calcular = () => {
    const s = avance.leer(arriba, vh, total);
    if (s === ultimo) return; // congelada (al subir) o sin cambios: no se toca nada
    ultimo = s;
    const { p, lee } = posicionHoja(s, cuenta, ini);
    // 1) Puntos de cada tarjeta y su altura real ahora (cerrada + lo ya revelado).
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
    // 2) La cadena: desde la tarjeta al frente (i0) hacia abajo, cada una a continuación de la anterior; entre dos
    //    posiciones enteras de `p` se interpola (las de abajo suben y la de al frente se va).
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
        // al frente o esperando debajo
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
        // ya pasó: se aleja en túnel hacia su nodo, que está en la línea
        escala = k[i] * Math.pow(0.8, d);
        y = SITIO - 26 * d;
        o = Math.max(1 - d * 0.33, 0);
        b = Math.min(d, 3) * 1.1;
      }
      // Fondo opaco desde que está a punto de llegar (d = -0,5) hasta que acaba de salir su texto (d = 0).
      const q = d < 0 ? lim((d + 0.9) / 0.4) : lim(1 - d / 0.6);
      f.style.setProperty("--hoja-fondo", `${(82 + 18 * q).toFixed(1)}%`);
      f.style.transform = `translateY(${y.toFixed(1)}px) scale(${escala.toFixed(3)})`;
      f.style.opacity = o.toFixed(3);
      f.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : "";
      f.style.visibility = o <= 0.01 || y > areaH ? "hidden" : "visible";
      f.style.zIndex = String(i + 1);
      // La línea llega hasta el fondo de la tarjeta más baja que se ve.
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
      f.classList.add("visible"); // por si `useRevelar` la dejó pendiente: al deshacer, que no quede oculta
    });
    quitarEstiloPuntos();
  };
}

/** Hoja de ruta fijada en móvil. `idioma` solo vuelve a montarla cuando cambia el texto (cambian las alturas). */
export function useHojaFijada(seccion: RefObject<HTMLElement | null>, idioma: string) {
  useEffect(() => {
    const sec = seccion.current;
    if (!sec) return;
    return mientrasHayMovimientoMovil(() => montarHoja(sec));
  }, [seccion, idioma]);
}

/* ------------------------------------------------------------------------------------------------------------- */
/* Pila de «Qué incluye»                                                                                         */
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
  let vh = window.innerHeight; // alto de pantalla con el que se midió (ver `enganchar`)
  let A = 0;
  const total = totalPila(N);

  const medir = () => {
    arriba = alturaCabecera();
    vh = window.innerHeight;
    const alto = vh - arriba;
    sec.classList.remove("pila-fijada"); // medir en flujo normal
    const mayor = Math.max(...tarjetas.map((t) => t.offsetHeight));
    sec.classList.add("pila-fijada");
    const sup = PILA.PASO * (N - 1) + 18; // sitio para las tarjetas que suben
    A = mayor + sup + 30;
    lista.style.setProperty("--pila-alto", `${A}px`);
    lista.style.setProperty("--pila-sup", `${sup}px`);
    const cabeza = altoDeLosDemas(escena, lista); // onda + título
    const hEsc = cabeza + A;
    // Se centra la PILA (no el conjunto con título y onda): su centro visual queda en el centro de la zona útil.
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
        // llega desde abajo, girando hacia su ángulo
        const u = Math.min(-d, 1);
        y = (A + 40) * Math.pow(u, 1.15);
        giro += signo * 9 * u;
        x += signo * 36 * u;
      } else {
        // posada: las anteriores suben un poco y se oscurecen un pelo, para que se vea el borde de la pila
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
      t.classList.add("visible"); // por si `useRevelar` la dejó pendiente: al deshacer, que no quede oculta
    });
  };
}

/** Pila de tarjetas de «Qué incluye» en móvil. `idioma` vuelve a montarla cuando cambia el texto. */
export function usePilaTarjetas(seccion: RefObject<HTMLElement | null>, idioma: string) {
  useEffect(() => {
    const sec = seccion.current;
    if (!sec) return;
    return mientrasHayMovimientoMovil(() => montarPila(sec));
  }, [seccion, idioma]);
}

/* ------------------------------------------------------------------------------------------------------------- */
/* Volver al mismo punto                                                                                         */
/* ------------------------------------------------------------------------------------------------------------- */

const CLAVE_POSICION = "jah-scroll-portada";

/**
 * Si alguien se para en una tarjeta de «Qué incluye», pulsa «Más información» y vuelve atrás, tiene que reaparecer en
 * ESE punto de la animación (no en el principio de la portada).
 *
 * Normalmente ya lo hace el navegador / el enrutador de Next al restaurar el scroll (se comprobó en Chrome, tanto con
 * navegación interna como con carga completa). Pero las pistas de los efectos de arriba son MUY largas y su alto lo
 * pone JavaScript al montar: un navegador que restaure el scroll antes de eso (Safari, Firefox en algunos casos) lo
 * recortaría al final de la página, que entonces es más corta. Por eso, además, se recuerda la posición y, solo al
 * recargar o volver con el historial, se reaplica durante los primeros segundos si el navegador se quedó corto y el
 * usuario aún no ha tocado nada. No hace nada en escritorio (no hay pistas largas) ni en las pruebas (jsdom).
 */
export function useRecordarPosicion() {
  useEffect(() => {
    if (typeof window.matchMedia !== "function" || !window.matchMedia(MOVIL).matches) return;
    let guardado = 0;
    try {
      guardado = Number(sessionStorage.getItem(CLAVE_POSICION)) || 0;
    } catch {
      return; // sin almacenamiento (modo privado estricto): se confía en el navegador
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
          /* sin almacenamiento: nada que hacer */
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
    // Al volver/recargar, se empieza a recordar cuando ya ha pasado el intento de restaurar (si no, se pisaría lo
    // guardado con el recorte del navegador).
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

/**
 * Guided first-steps tour: a new person, with no servers, sees a guide that
 * takes them through the screens in order (Catalogue → activate → My servers → Tokens and connection → Social media) with a
 * "Got it" on each step. The person STARTS it ("Guided tour" button); it never launches on its own.
 *
 * The current step is kept in `sessionStorage` (this tab only) so it survives screen changes; a
 * window event tells the `RecorridoGuiado` component it has changed.
 */
import type { ClaveTexto } from "@/i18n/es";

export const CLAVE_RECORRIDO = "jh-recorrido";
const EVENTO = "jh-recorrido";

export interface PasoRecorrido {
  titulo: ClaveTexto;
  texto: ClaveTexto;
  /** Selector of the highlighted menu item (if not visible —menu closed on mobile— the step still shows, without highlight). */
  objetivo?: string;
  /** Screen that "Got it" leads to (the last step leads nowhere). */
  siguienteRuta?: string;
}

export const PASOS_RECORRIDO: readonly PasoRecorrido[] = [
  {
    titulo: "tour1T",
    texto: "tour1",
    objetivo: 'a[href="/catalog"]',
    siguienteRuta: "/catalog",
  },
  { titulo: "tour2T", texto: "tour2", siguienteRuta: "/servers" },
  {
    titulo: "tour3T",
    texto: "tour3",
    objetivo: 'a[href="/servers"]',
    siguienteRuta: "/settings/tokens",
  },
  {
    titulo: "tour4T",
    texto: "tour4",
    objetivo: 'a[href="/settings/tokens"]',
    siguienteRuta: "/inbox",
  },
  { titulo: "tour5T", texto: "tour5" },
];

/** The current step, or `null` if no tour is running. */
export function pasoActual(): number | null {
  try {
    const n = Number(sessionStorage.getItem(CLAVE_RECORRIDO));
    const crudo = sessionStorage.getItem(CLAVE_RECORRIDO);
    return crudo !== null && Number.isInteger(n) && n >= 0 && n < PASOS_RECORRIDO.length ? n : null;
  } catch {
    return null;
  }
}

/** Sets the step (or ends the tour with `null`) and notifies the screen. */
export function fijarPasoRecorrido(paso: number | null): void {
  try {
    if (paso === null) sessionStorage.removeItem(CLAVE_RECORRIDO);
    else sessionStorage.setItem(CLAVE_RECORRIDO, String(paso));
  } catch {
    /* no storage: the tour is not saved, but nothing breaks */
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Subscribes to step changes; returns the function that stops listening. */
export function alCambiarRecorrido(oyente: () => void): () => void {
  window.addEventListener(EVENTO, oyente);
  return () => window.removeEventListener(EVENTO, oyente);
}

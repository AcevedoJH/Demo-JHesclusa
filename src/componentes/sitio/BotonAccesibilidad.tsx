"use client";

/**
 * Floating accessibility button of the public site. Bottom right on the home page and on all
 * pages with `MarcoPublico` (documentation, legal, contact…); the panel does not carry it because it already has
 * Preferences → Accessibility. It offers the SAME four options: text size, high contrast, fewer
 * animations and compact view.
 *
 * Where it is stored:
 *  - Always on this device (`jah-a11y`, the copy read by the startup script so as not to flicker) and applied at
 *    once with `fijarAccesibilidad` (`data-*` attributes on <html> read by `tokens.css`).
 *  - With a session, also on the account (`ajustes.guardar`), so the panel does not undo it on entering.
 *
 * Accessible: button with `aria-expanded`/`aria-controls`; the size is a radio group (arrows); the options are
 * switches (`role="switch"`). Escape or a click outside closes the panel and focus returns to the button.
 *
 * "Button position" moves it to the left corner (and the mobile menu too): see `lib/ladoControles.ts`.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { InterruptorLado } from "@/componentes/sitio/InterruptorLado";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { PreferenciasAccesibilidad, TamanoTexto } from "@/datos/tipos";
import { usePreferencias } from "@/i18n/proveedor";
import {
  ACCESIBILIDAD_POR_DEFECTO,
  CLAVE_ACCESIBILIDAD,
  fijarAccesibilidad,
} from "@/lib/accesibilidad";

/** Reads the device's copy; if there is none or it is not understood, the normal one. */
function leerCopia(): PreferenciasAccesibilidad {
  try {
    const guardado = JSON.parse(
      localStorage.getItem(CLAVE_ACCESIBILIDAD) ?? "null",
    ) as Partial<PreferenciasAccesibilidad> | null;
    return { ...ACCESIBILIDAD_POR_DEFECTO, ...(guardado ?? {}) };
  } catch {
    return { ...ACCESIBILIDAD_POR_DEFECTO };
  }
}

const TAMANOS: { valor: TamanoTexto; es: string; en: string; letra: string }[] = [
  { valor: "normal", es: "Normal", en: "Normal", letra: "0.95rem" },
  { valor: "large", es: "Grande", en: "Large", letra: "1.15rem" },
  { valor: "xlarge", es: "Muy grande", en: "Extra large", letra: "1.35rem" },
];

export function BotonAccesibilidad() {
  const { idioma } = usePreferencias();
  const es = idioma === "es";
  const datos = useDatos();
  const { sesion } = useSesion();
  const conSesion = sesion.estado === "autenticado";
  const [abierto, setAbierto] = useState(false);
  // Until mounted in the browser what is stored is not known: it starts with the normal (same on server and client).
  const [prefs, setPrefs] = useState<PreferenciasAccesibilidad>(ACCESIBILIDAD_POR_DEFECTO);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");
  const idPanel = `a11y-panel-${id}`;
  const idTitulo = `a11y-titulo-${id}`;

  useEffect(() => {
    // Reading storage can only be done in the browser (after the first paint).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- single read after hydration (see above)
    setPrefs(leerCopia());
  }, []);

  // On opening, focus goes to the ticked size; Escape or a click outside closes and focus returns to the button.
  useEffect(() => {
    if (!abierto) return;
    panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbierto(false);
      boton.current?.focus();
    };
    const fuera = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", fuera);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", fuera);
    };
  }, [abierto]);

  function cambiar(cambios: Partial<PreferenciasAccesibilidad>) {
    const nuevas = { ...prefs, ...cambios };
    setPrefs(nuevas);
    fijarAccesibilidad(nuevas);
    // With a session, also on the account (if it fails, it stays on the device; the panel reads it again on entering).
    if (conSesion) datos.ajustes.guardar({ accesibilidad: cambios }).catch(() => undefined);
  }

  /** Arrows inside the size group: they move to the next/previous and choose it (radio-group pattern). */
  function teclaTamano(e: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    const siguiente = TAMANOS[(i + paso + TAMANOS.length) % TAMANOS.length];
    if (!siguiente) return;
    cambiar({ tamanoTexto: siguiente.valor });
    panel.current?.querySelector<HTMLElement>(`[data-tam="${siguiente.valor}"]`)?.focus();
  }

  const cambiado =
    prefs.reducirMovimiento ||
    prefs.contrasteAlto ||
    prefs.tamanoTexto !== "normal" ||
    prefs.densidad !== "comfortable";

  const opcion = (
    clave: "contraste" | "movimiento" | "densidad",
    titulo: string,
    detalle: string,
    activa: boolean,
    alCambiar: (v: boolean) => void,
  ) => (
    <label className="a11y-opcion" htmlFor={`a11y-${clave}-${id}`}>
      <span>
        {titulo}
        <small>{detalle}</small>
      </span>
      <input
        id={`a11y-${clave}-${id}`}
        type="checkbox"
        role="switch"
        checked={activa}
        onChange={(e) => alCambiar(e.target.checked)}
      />
    </label>
  );

  return (
    <div className="a11y-flotante" ref={raiz}>
      <div
        className="a11y-panel"
        id={idPanel}
        role="region"
        aria-labelledby={idTitulo}
        hidden={!abierto}
        ref={panel}
      >
        <h2 id={idTitulo}>{es ? "Accesibilidad" : "Accessibility"}</h2>
        <p className="a11y-intro">
          {conSesion
            ? es
              ? "Se aplica al momento y se guarda en tu cuenta."
              : "Applied immediately and saved to your account."
            : es
              ? "Se aplica al momento y se guarda en este dispositivo."
              : "Applied immediately and saved on this device."}
        </p>
        <fieldset>
          <legend>{es ? "Tamaño del texto" : "Text size"}</legend>
          <div
            className="a11y-tamanos"
            role="radiogroup"
            aria-label={es ? "Tamaño del texto" : "Text size"}
          >
            {TAMANOS.map((t, i) => (
              <button
                key={t.valor}
                type="button"
                role="radio"
                data-tam={t.valor}
                aria-checked={prefs.tamanoTexto === t.valor}
                tabIndex={prefs.tamanoTexto === t.valor ? 0 : -1}
                onClick={() => cambiar({ tamanoTexto: t.valor })}
                onKeyDown={(e) => teclaTamano(e, i)}
              >
                <b style={{ fontSize: t.letra }} aria-hidden="true">
                  A
                </b>
                <span>{es ? t.es : t.en}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {opcion(
          "contraste",
          es ? "Contraste alto" : "High contrast",
          es ? "Bordes y textos más marcados" : "Stronger borders and text",
          prefs.contrasteAlto,
          (v) => cambiar({ contrasteAlto: v }),
        )}
        {opcion(
          "movimiento",
          es ? "Reducir animaciones" : "Reduce animations",
          es
            ? "Para el fondo, el esquema y las transiciones. Si tu sistema ya lo pide, se respeta siempre."
            : "Stops the background, diagram and transitions. If your system already asks for it, it is always respected.",
          prefs.reducirMovimiento,
          (v) => cambiar({ reducirMovimiento: v }),
        )}
        {opcion(
          "densidad",
          es ? "Vista compacta" : "Compact view",
          es ? "Menos espacio entre elementos" : "Less space between elements",
          prefs.densidad === "compact",
          (v) => cambiar({ densidad: v ? "compact" : "comfortable" }),
        )}
        {/* Button side: the same setting as the mobile menu's switch; "Reset" does not touch it. */}
        <InterruptorLado
          titulo={es ? "Posición del botón" : "Button position"}
          nota={es ? "También mueve el menú del móvil." : "Also moves the mobile menu."}
        />
        <div className="a11y-pie">
          <button
            type="button"
            onClick={() => {
              cambiar({ ...ACCESIBILIDAD_POR_DEFECTO });
              panel.current?.querySelector<HTMLElement>('[data-tam="normal"]')?.focus();
            }}
          >
            {es ? "Restablecer" : "Reset"}
          </button>
          {conSesion && (
            <Link href="/settings/preferences">
              {es ? "Más en Preferencias" : "More in Preferences"} →
            </Link>
          )}
        </div>
      </div>
      <button
        ref={boton}
        type="button"
        className="a11y-boton"
        aria-expanded={abierto}
        aria-controls={idPanel}
        aria-label={
          es
            ? "Accesibilidad: tamaño del texto, contraste y animaciones"
            : "Accessibility: text size, contrast and animations"
        }
        title={es ? "Accesibilidad" : "Accessibility"}
        onClick={() => setAbierto((a) => !a)}
      >
        {/* Universal accessibility icon (person with open arms), drawn here. */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="7.2" r="1.3" fill="currentColor" stroke="none" />
          <path d="M7.5 10l4.5 1 4.5-1M12 11v3.2M12 14.2l-2.3 4M12 14.2l2.3 4" />
        </svg>
        {cambiado && <span className="a11y-marca" aria-hidden="true" />}
      </button>
    </div>
  );
}

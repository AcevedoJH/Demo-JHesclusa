"use client";

/**
 * Botón flotante de accesibilidad del sitio público (doc 35, 2026-12-17). Abajo a la derecha en la portada y en todas
 * las páginas con `MarcoPublico` (documentación, legales, contacto…); el panel no lo lleva porque ya tiene
 * Preferencias → Accesibilidad. Ofrece las MISMAS cuatro opciones: tamaño del texto, contraste alto, menos
 * animaciones y vista compacta.
 *
 * Dónde se guarda:
 *  - Siempre en este dispositivo (`jah-a11y`, la copia que lee el script de arranque para no parpadear) y se aplica al
 *    momento con `fijarAccesibilidad` (atributos `data-*` en <html> que lee `tokens.css`).
 *  - Con sesión, además en la cuenta (`ajustes.guardar`), para que el panel no lo deshaga al entrar.
 *
 * Accesible: botón con `aria-expanded`/`aria-controls`; el tamaño es un grupo de radio (flechas); las opciones son
 * interruptores (`role="switch"`). Escape o un clic fuera cierran el panel y el foco vuelve al botón.
 *
 * «Posición del botón» (17/12) lo pasa a la esquina izquierda (y también el menú del móvil): ver `lib/ladoControles.ts`.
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

/** Lee la copia del dispositivo; si no hay o no se entiende, lo normal. */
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
  // Hasta montar en el navegador no se sabe lo guardado: se empieza con lo normal (igual en servidor y cliente).
  const [prefs, setPrefs] = useState<PreferenciasAccesibilidad>(ACCESIBILIDAD_POR_DEFECTO);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");
  const idPanel = `a11y-panel-${id}`;
  const idTitulo = `a11y-titulo-${id}`;

  useEffect(() => {
    // Leer el almacenamiento solo puede hacerse ya en el navegador (después del primer pintado).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única tras hidratar (ver arriba)
    setPrefs(leerCopia());
  }, []);

  // Al abrir, el foco va al tamaño marcado; Escape o un clic fuera cierran y el foco vuelve al botón.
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
    // Con sesión, también en la cuenta (si falla, queda en el dispositivo; el panel lo vuelve a leer al entrar).
    if (conSesion) datos.ajustes.guardar({ accesibilidad: cambios }).catch(() => undefined);
  }

  /** Flechas dentro del grupo de tamaños: pasan al siguiente/anterior y lo eligen (patrón de grupo de radio). */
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
        {/* Lado del botón (17/12): el mismo ajuste que el interruptor del menú móvil; «Restablecer» no lo toca. */}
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
        {/* Icono de accesibilidad universal (persona con los brazos abiertos), dibujado aquí. */}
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

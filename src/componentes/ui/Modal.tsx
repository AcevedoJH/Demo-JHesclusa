"use client";

/**
 * Accessible modal window.
 *  - It blocks the background and closes with Escape or on clicking outside.
 *  - "Focus trap": Tab and Shift+Tab cycle only inside the window.
 *  - On opening, focus moves to the window; on closing, it returns to the element that opened it.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { IconoCerrar } from "@/componentes/ui/Iconos";

interface Props {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  /**
   * DELIBERATE-close window (for important actions, e.g. a value shown only once):
   * it does NOT close with Escape nor on clicking outside, only with the "X" at the top right or with a button
   * inside. This way a mistaken click or key does not lose what is being shown.
   */
  soloConBoton?: boolean;
  /** Accessible text of the "X" (only with `soloConBoton`); set by whoever uses the window, already translated. */
  etiquetaCerrar?: string;
  /** Own width of the window (default 480 px), e.g. `"min(960px, 100%)"` for long tables. */
  ancho?: string;
  children: ReactNode;
}

/** Selector of the elements that can receive keyboard focus. */
const FOCALIZABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  abierto,
  titulo,
  onCerrar,
  soloConBoton = false,
  etiquetaCerrar = "Cerrar",
  ancho,
  children,
}: Props) {
  const idTitulo = useId();
  const ventana = useRef<HTMLDivElement>(null);
  // Always the latest props, WITHOUT changing the effect below: if the parent passes a new function on
  // every render (the usual thing), the effect re-ran and returned focus to the top of the window, jumping the
  // scroll away from where you were (on mobile, when tapping a button at the bottom). It must only restart on open/close.
  const alCerrar = useRef(onCerrar);
  const cierreDeliberado = useRef(soloConBoton);
  useEffect(() => {
    alCerrar.current = onCerrar;
    cierreDeliberado.current = soloConBoton;
  });

  useEffect(() => {
    if (!abierto) return;
    // We remember who had focus to give it back on closing.
    const anterior = document.activeElement as HTMLElement | null;
    // Initial focus: first interactive element, or the window itself if there is none.
    const primero = ventana.current?.querySelector<HTMLElement>(FOCALIZABLES);
    (primero ?? ventana.current)?.focus();

    function alPulsarTecla(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        // With several windows open (one on top of another), Escape only closes the top one.
        const fondos = document.querySelectorAll(".modal-bg");
        const arriba = fondos[fondos.length - 1];
        if (!cierreDeliberado.current && ventana.current?.closest(".modal-bg") === arriba)
          alCerrar.current();
        return;
      }
      if (evento.key !== "Tab" || !ventana.current) return;
      // Focus trap: if focus leaves through one end, we send it back to the other.
      // Elements hidden with `hidden` are skipped (they cannot be focused and would break the wrap-around).
      const lista = Array.from(ventana.current.querySelectorAll<HTMLElement>(FOCALIZABLES)).filter(
        (el) => !el.closest("[hidden]"),
      );
      if (lista.length === 0) {
        evento.preventDefault();
        return;
      }
      const primerElemento = lista[0];
      const ultimo = lista[lista.length - 1];
      // If focus is on the window itself (e.g. it opened while its content was still loading and there was nothing to
      // focus) or on something not in the list, it is not allowed out either: Shift+Tab would go to the back of the page.
      const activo = document.activeElement as HTMLElement | null;
      const fueraDeLista = activo === null || !lista.includes(activo);
      if (evento.shiftKey && (activo === primerElemento || fueraDeLista)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (activo === ultimo || fueraDeLista)) {
        evento.preventDefault();
        primerElemento.focus();
      }
    }

    document.addEventListener("keydown", alPulsarTecla);
    return () => {
      document.removeEventListener("keydown", alPulsarTecla);
      anterior?.focus();
    };
  }, [abierto]);

  if (!abierto) return null;

  return (
    <div
      className="modal-bg"
      // Close only if the background is clicked, not the window's content.
      onMouseDown={(e) => {
        if (!soloConBoton && e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        ref={ventana}
        className="card modal"
        style={{
          ...(soloConBoton ? { position: "relative" } : {}),
          ...(ancho ? { width: ancho } : {}),
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
      >
        {soloConBoton && (
          <Boton className="modal-cerrar" onClick={onCerrar} aria-label={etiquetaCerrar}>
            <IconoCerrar />
          </Boton>
        )}
        <h2 id={idTitulo} style={soloConBoton ? { paddingRight: 40 } : undefined}>
          {titulo}
        </h2>
        {children}
      </div>
    </div>
  );
}

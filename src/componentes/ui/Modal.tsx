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
        if (!soloConBoton && ventana.current?.closest(".modal-bg") === arriba) onCerrar();
        return;
      }
      if (evento.key !== "Tab" || !ventana.current) return;
      // Focus trap: if focus leaves through one end, we send it back to the other.
      const lista = Array.from(ventana.current.querySelectorAll<HTMLElement>(FOCALIZABLES));
      if (lista.length === 0) {
        evento.preventDefault();
        return;
      }
      const primerElemento = lista[0];
      const ultimo = lista[lista.length - 1];
      if (evento.shiftKey && document.activeElement === primerElemento) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primerElemento.focus();
      }
    }

    document.addEventListener("keydown", alPulsarTecla);
    return () => {
      document.removeEventListener("keydown", alPulsarTecla);
      anterior?.focus();
    };
  }, [abierto, onCerrar, soloConBoton]);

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

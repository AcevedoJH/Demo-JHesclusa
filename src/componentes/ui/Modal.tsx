"use client";

/**
 * Ventana modal accesible.
 *  - Bloquea el fondo y se cierra con Escape o al pulsar fuera.
 *  - «Trampa de foco»: Tab y Mayús+Tab circulan solo dentro de la ventana.
 *  - Al abrir, el foco pasa a la ventana; al cerrar, vuelve al elemento que la abrió.
 * (Era una mejora pendiente de la maqueta, ver doc 07 Fase 2.)
 */
import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  children: ReactNode;
}

/** Selector de los elementos que pueden recibir el foco con el teclado. */
const FOCALIZABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ abierto, titulo, onCerrar, children }: Props) {
  const idTitulo = useId();
  const ventana = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    // Recordamos quién tenía el foco para devolvérselo al cerrar.
    const anterior = document.activeElement as HTMLElement | null;
    // Foco inicial: primer elemento interactivo, o la propia ventana si no hay.
    const primero = ventana.current?.querySelector<HTMLElement>(FOCALIZABLES);
    (primero ?? ventana.current)?.focus();

    function alPulsarTecla(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        onCerrar();
        return;
      }
      if (evento.key !== "Tab" || !ventana.current) return;
      // Trampa de foco: si el foco se sale por un extremo, lo devolvemos al otro.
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
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div
      className="modal-bg"
      // Cerrar solo si se pulsa el fondo, no el contenido de la ventana.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        ref={ventana}
        className="card modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
      >
        <h2 id={idTitulo}>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

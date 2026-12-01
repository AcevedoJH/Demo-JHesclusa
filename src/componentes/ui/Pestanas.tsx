"use client";

/**
 * Pestañas en forma de píldora (filtros de la bandeja y secciones de una pantalla). Es una lista de botones con
 * la semántica de «tablist» para los lectores de pantalla.
 *
 * Si se da `idBase`, siguen el patrón completo de pestañas de WAI-ARIA: cada pestaña enlaza con su panel
 * (`aria-controls` → `<idBase>-panel-<valor>`, que lo pinta quien las usa con `idPanel`), solo la activa entra
 * en el orden del Tab y se navega con las flechas, Inicio y Fin (la pestaña se activa al enfocarla).
 */
import { useRef, type KeyboardEvent } from "react";

export interface Pestana<T extends string> {
  valor: T;
  texto: string;
}

interface Props<T extends string> {
  pestanas: Pestana<T>[];
  activa: T;
  onCambio: (valor: T) => void;
  etiqueta: string;
  /** Activa el patrón completo y fija los identificadores (`<idBase>-tab-<valor>` y `<idBase>-panel-<valor>`). */
  idBase?: string;
}

/** Identificador del panel que controla la pestaña de un `valor` (para que el panel lo lleve como `id`). */
export const idPanel = (idBase: string, valor: string) => `${idBase}-panel-${valor}`;
/** Identificador de la pestaña de un `valor` (para `aria-labelledby` del panel). */
export const idPestana = (idBase: string, valor: string) => `${idBase}-tab-${valor}`;

export function Pestanas<T extends string>({
  pestanas,
  activa,
  onCambio,
  etiqueta,
  idBase,
}: Props<T>) {
  const botones = useRef<(HTMLButtonElement | null)[]>([]);

  function alPulsar(e: KeyboardEvent<HTMLButtonElement>, indice: number) {
    if (!idBase) return;
    const ultimo = pestanas.length - 1;
    const destino =
      e.key === "ArrowRight"
        ? indice === ultimo
          ? 0
          : indice + 1
        : e.key === "ArrowLeft"
          ? indice === 0
            ? ultimo
            : indice - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? ultimo
              : null;
    if (destino === null) return;
    e.preventDefault();
    botones.current[destino]?.focus();
    onCambio(pestanas[destino]!.valor);
  }

  return (
    <div className="tabs" role="tablist" aria-label={etiqueta}>
      {pestanas.map((p, i) => (
        <button
          key={p.valor}
          ref={(el) => {
            botones.current[i] = el;
          }}
          type="button"
          role="tab"
          id={idBase ? idPestana(idBase, p.valor) : undefined}
          aria-selected={activa === p.valor}
          aria-controls={idBase ? idPanel(idBase, p.valor) : undefined}
          tabIndex={idBase && activa !== p.valor ? -1 : undefined}
          className={`tab ${activa === p.valor ? "active" : ""}`.trim()}
          onClick={() => onCambio(p.valor)}
          onKeyDown={(e) => alPulsar(e, i)}
        >
          {p.texto}
        </button>
      ))}
    </div>
  );
}

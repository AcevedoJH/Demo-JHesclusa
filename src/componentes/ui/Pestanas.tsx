"use client";

/**
 * Pill-shaped tabs (inbox filters and sections of a screen). It is a list of buttons with
 * the "tablist" semantics for screen readers.
 *
 * If `idBase` is given, they follow the full WAI-ARIA tabs pattern: each tab links to its panel
 * (`aria-controls` → `<idBase>-panel-<value>`, which whoever uses them renders with `idPanel`), only the active one enters
 * the Tab order and navigation is with the arrows, Home and End (the tab activates on being focused).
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
  /** Activates the full pattern and sets the identifiers (`<idBase>-tab-<value>` and `<idBase>-panel-<value>`). */
  idBase?: string;
}

/** Identifier of the panel controlled by the tab of a `valor` (so the panel carries it as `id`). */
export const idPanel = (idBase: string, valor: string) => `${idBase}-panel-${valor}`;
/** Identifier of the tab of a `valor` (for the panel's `aria-labelledby`). */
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

/**
 * Segmented selector: a group of buttons of which only one is active
 * (used to choose theme and language). It is a "radiogroup" so screen readers
 * announce it as a single choice.
 */
import type { ReactNode } from "react";

export interface OpcionSegmento<T extends string> {
  valor: T;
  /** Visible content of the button (icon or short text). */
  contenido: ReactNode;
  /** Full accessible name ("Light", "Spanish"…). */
  etiqueta: string;
  /** Language code of the option's text, if it differs from the page's. */
  lang?: string;
}

interface Props<T extends string> {
  opciones: OpcionSegmento<T>[];
  valor: T;
  onCambio: (valor: T) => void;
  /** Name of the group for screen readers ("Theme", "Language"). */
  etiquetaGrupo: string;
}

export function SelectorSegmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  etiquetaGrupo,
}: Props<T>) {
  return (
    <div className="seg" role="radiogroup" aria-label={etiquetaGrupo}>
      {opciones.map((opcion) => (
        <button
          key={opcion.valor}
          type="button"
          role="radio"
          aria-checked={valor === opcion.valor}
          title={opcion.etiqueta}
          aria-label={opcion.etiqueta}
          lang={opcion.lang}
          onClick={() => onCambio(opcion.valor)}
        >
          {opcion.contenido}
        </button>
      ))}
    </div>
  );
}

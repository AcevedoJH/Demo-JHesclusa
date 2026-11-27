/**
 * Selector segmentado: un grupo de botones del que solo uno está activo
 * (se usa para elegir tema e idioma). Es un «radiogroup» para que los lectores
 * de pantalla lo anuncien como una elección única.
 */
import type { ReactNode } from "react";

export interface OpcionSegmento<T extends string> {
  valor: T;
  /** Contenido visible del botón (icono o texto corto). */
  contenido: ReactNode;
  /** Nombre accesible completo («Claro», «Español»…). */
  etiqueta: string;
  /** Código de idioma del texto de la opción, si difiere del de la página. */
  lang?: string;
}

interface Props<T extends string> {
  opciones: OpcionSegmento<T>[];
  valor: T;
  onCambio: (valor: T) => void;
  /** Nombre del grupo para lectores de pantalla («Tema», «Idioma»). */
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

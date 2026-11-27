/**
 * Pestañas en forma de píldora (filtros de la bandeja). Es una lista de botones con
 * la semántica de «tablist» para los lectores de pantalla.
 */
export interface Pestana<T extends string> {
  valor: T;
  texto: string;
}

interface Props<T extends string> {
  pestanas: Pestana<T>[];
  activa: T;
  onCambio: (valor: T) => void;
  etiqueta: string;
}

export function Pestanas<T extends string>({ pestanas, activa, onCambio, etiqueta }: Props<T>) {
  return (
    <div className="tabs" role="tablist" aria-label={etiqueta}>
      {pestanas.map((p) => (
        <button
          key={p.valor}
          type="button"
          role="tab"
          aria-selected={activa === p.valor}
          className={`tab ${activa === p.valor ? "active" : ""}`.trim()}
          onClick={() => onCambio(p.valor)}
        >
          {p.texto}
        </button>
      ))}
    </div>
  );
}

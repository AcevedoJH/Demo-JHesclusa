/**
 * Barra de avisos 1/2/3 de una cuenta suspendida (doc 11 §5.4): tres tramos que se
 * rellenan según el número de aviso. En el tercero se pinta en rojo (bloqueo).
 */
interface Props {
  aviso: 1 | 2 | 3;
  /** Texto accesible que describe el estado («Aviso 2 de 3…»). */
  etiqueta: string;
}

export function BarraAvisos({ aviso, etiqueta }: Props) {
  return (
    <div
      className={`strikes ${aviso === 3 ? "blocked" : ""}`.trim()}
      role="img"
      aria-label={etiqueta}
    >
      {[1, 2, 3].map((tramo) => (
        <span key={tramo} className={tramo <= aviso ? "on" : ""} />
      ))}
    </div>
  );
}
